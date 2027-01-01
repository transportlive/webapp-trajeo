import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { session } from '@/api/session';
import { PHOTO_LICENSE_VERSION } from '@/config';
import { serverConfig } from '@/features/config';
import { appendFile } from '@/features/formFile';
import { goBack } from '@/features/navigation';
import { useRoute } from '@/features/network';
import { preparePhoto } from '@/features/photoFile';
import type { PreparedPhoto } from '@/features/photoFile';
import { strings } from '@/i18n';
import { invalidateResources } from '@/api/resource';
import { useStore } from '@/lib/store';
import { radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { CheckRow } from '@/ui/Rows';
import { RouteRow } from '@/features/transit/RouteRow';
import { Screen } from '@/ui/Screen';
import { ErrorNotice, Notice } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

/** What the server takes for a model. */
const MODEL = /^[\p{L}\p{N} .\-/+'()]*$/u;

export default function NewPhotoScreen() {
  const { routeId } = useLocalSearchParams<{ routeId: string }>();
  const route = useRoute(routeId);
  const user = useStore(session, (state) => state.user);
  const enabled = useStore(serverConfig, (state) => state.config?.photosEnabled ?? false);
  const [photo, setPhoto] = useState<PreparedPhoto | null>(null);
  const [model, setModel] = useState('');
  const [checked, setChecked] = useState(false);
  const [licensed, setLicensed] = useState(false);
  const [openData, setOpenData] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [sent, setSent] = useState(false);

  if (!enabled || !routeId) {
    return (
      <Screen>
        <Notice text={strings.photos.disabled} />
      </Screen>
    );
  }
  if (!user) {
    return (
      <Screen>
        <Notice text={strings.photos.needsAccount} />
        <Button label={strings.rule.createAccount} kind="primary" onPress={() => router.push('/account/sign-in')} />
      </Screen>
    );
  }
  if (sent) {
    return (
      <Screen>
        <Notice text={strings.photoNew.sent} tone="ok" />
        <Button label={strings.photos.mine} onPress={() => router.replace('/photos/mine')} />
      </Screen>
    );
  }

  const modelInvalid = !MODEL.test(model);
  const pick = async (source: 'camera' | 'library') => {
    setNote(null);
    // The library opens the system picker, which needs no permission.
    if (source === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
      setNote(strings.photoNew.denied);
      return;
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], exif: false, quality: 1 };
    const picked = await (source === 'camera' ? ImagePicker.launchCameraAsync(options) : ImagePicker.launchImageLibraryAsync(options));
    if (picked.canceled) return;
    const [asset] = picked.assets;
    setChecked(false);
    try {
      setPhoto(await preparePhoto(asset.uri, asset.width, asset.height));
    } catch {
      setPhoto(null);
      setNote(strings.photoNew.unreadable);
    }
  };

  const send = async () => {
    if (!photo) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('routeId', routeId);
      form.append('licenseVersion', PHOTO_LICENSE_VERSION);
      form.append('openDataConsent', String(openData));
      if (model.trim()) form.append('vehicleModel', model.trim());
      appendFile(form, 'image', photo);
      await api.sendPhoto(form);
      invalidateResources('me/photos');
      setSent(true);
    } catch (caught) {
      setError(caught);
    }
    setBusy(false);
  };

  return (
    <Screen>
      {route ? <RouteRow route={route} /> : null}
      {strings.photoNew.guidelines.map((line) => (
        <Txt key={line} style={styles.line}>
          {line}
        </Txt>
      ))}
      {photo ? (
        <Image source={photo.uri} accessibilityLabel={strings.photoNew.preview} contentFit="contain" style={[styles.preview, { aspectRatio: photo.width / photo.height }]} />
      ) : null}
      <View style={styles.stack}>
        {Platform.OS === 'web' ? null : <Button label={strings.photoNew.camera} kind={photo ? 'secondary' : 'primary'} onPress={() => void pick('camera')} />}
        <Button label={photo ? strings.photoNew.change : strings.photoNew.library} onPress={() => void pick('library')} />
      </View>
      {note ? <Notice text={note} tone="danger" /> : null}
      {photo ? (
        <>
          <Field label={strings.photoNew.model} value={model} onChangeText={(text) => setModel(text.replace(/’/g, "'"))} maxLength={60} error={modelInvalid ? strings.photoNew.modelInvalid : null} />
          <CheckRow label={strings.photoNew.check} checked={checked} onChange={setChecked} />
          <CheckRow label={strings.photoNew.license} checked={licensed} onChange={setLicensed} />
          <CheckRow label={strings.photoNew.openData} checked={openData} onChange={setOpenData} />
          <Meta style={styles.line}>
            {`${strings.photoNew.credit(user.displayName)}. ${strings.photoNew.process}`}
          </Meta>
          {error ? <ErrorNotice error={error} /> : null}
          <Button label={strings.photoNew.send} kind="primary" busy={busy} disabled={!checked || !licensed || modelInvalid} onPress={() => void send()} />
        </>
      ) : null}
      <Button label={strings.common.cancel} onPress={() => goBack('/')} style={styles.stack} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  line: { marginBottom: space.x2 },
  preview: { width: '100%', maxHeight: 420, borderRadius: radius.sign },
  stack: { gap: space.x2, marginVertical: space.x3 },
});
