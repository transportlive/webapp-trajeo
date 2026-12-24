import { randomUUID } from 'node:crypto';
import type { OwnPhoto } from '../../src/models/photo.ts';
import { requireAccount } from './accounts.ts';
import type { Answer, Call } from './http.ts';
import { Failure, rawBodyOf } from './http.ts';
import { PHOTOS, now } from './settings.ts';

const photos = new Map<string, OwnPhoto & { owner: string; sentAt: number; bytes: Buffer; type: string }>();
const notices = new Map<string, { noticeId: string; photoId: string; status: 'open' | 'decided'; receivedAt: number }>();

const publicPhoto = ({ id, routeId, vehicleModel, month, credit, url, thumbUrl }: OwnPhoto) => ({ id, routeId, vehicleModel, month, credit, url, thumbUrl });
/** Stands in for the moderator, so that every state can be seen in development. */
function moderate() {
  for (const photo of photos.values()) if (photo.status === 'pending' && now() - photo.sentAt > 20) photo.status = 'approved';
}

export async function photoRoutes(call: Call): Promise<Answer | undefined> {
  const { request, key, params } = call;
  const [, resource, id, action] = call.path;
  switch (key) {
    case 'GET /v1/me/photos': {
      const { user } = requireAccount(request);
      moderate();
      return { json: { items: [...photos.values()].filter((photo) => photo.owner === user.id).map((photo) => ({ ...publicPhoto(photo), status: photo.status, reason: photo.reason })), nextCursor: null } };
    }
  }
  if (resource === 'photos' && !PHOTOS) throw new Failure(403, 'feature_disabled');
  if (key === 'GET /v1/photos') {
    moderate();
    return { json: { items: [...photos.values()].filter((photo) => photo.status === 'approved' && photo.routeId === params.get('routeId')).map(publicPhoto), nextCursor: null } };
  }
  if (key === 'POST /v1/photos') {
    const { user } = requireAccount(request);
    const form = await new Response(new Uint8Array(await rawBodyOf(request)), { headers: { 'Content-Type': request.headers['content-type'] ?? '' } })
      .formData()
      // React Native's own FormData type has no `get`.
      .then((data) => data as unknown as { get: (name: string) => string | Blob | null });
    const image = form.get('image');
    if (!(image instanceof Blob) || !form.get('licenseVersion')) throw new Failure(400, 'bad_request');
    if (!image.type.startsWith('image/')) throw new Failure(415, 'unsupported_media');
    const photoId = randomUUID();
    photos.set(photoId, {
      id: photoId,
      routeId: String(form.get('routeId')),
      vehicleModel: form.get('vehicleModel') ? String(form.get('vehicleModel')) : null,
      month: new Date().toISOString().slice(0, 7),
      credit: user.displayName,
      url: `/v1/photos/${photoId}/1280.webp`,
      thumbUrl: `/v1/photos/${photoId}/320.webp`,
      status: 'pending',
      reason: null,
      owner: user.id,
      sentAt: now(),
      bytes: Buffer.from(await image.arrayBuffer()),
      type: image.type,
    });
    return { status: 201, json: { id: photoId, status: 'pending' } };
  }
  if (resource === 'photos' && id) {
    const photo = photos.get(id);
    if (!photo) throw new Failure(404, 'not_found');
    if (request.method === 'DELETE') {
      if (photo.owner !== requireAccount(request).user.id) throw new Failure(403, 'forbidden');
      photos.delete(id);
      return { status: 204 };
    }
    if (action === 'flag') {
      const noticeId = randomUUID();
      notices.set(noticeId, { noticeId, photoId: id, status: 'open', receivedAt: now() });
      return { status: 201, json: { noticeId } };
    }
    if (photo.status === 'approved') return { bytes: photo.bytes, type: photo.type };
  }
  if (resource === 'notices' && id) {
    const notice = notices.get(id);
    if (notice) return { json: { ...notice, decision: null, reason: null, decidedAt: null } };
  }
  return undefined;
}
