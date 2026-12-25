/** Left alone by encodeURIComponent, but a mark of formatting or the end of a sentence in a message. */
const MARKS = /[!'()*~_.]/g;
const encoded = (mark: string) => `%${mark.charCodeAt(0).toString(16).toUpperCase()}`;

/** A value in a link: the ":" of the ids stays as it is, no messaging app encodes it a second time. */
export const formEncoded = (value: string) => encodeURIComponent(value).replace(MARKS, encoded).replaceAll('%3A', ':');

/**
 * Address of a stop, for someone else: the stop and nothing about who sends it. The ":" of the ids stays as it
 * is, like in the addresses of Wikipedia: it is allowed there, and no messaging app encodes it a second time.
 */
export const stopLink = (origin: string, stopId: string) =>
  `${origin}/stop/${formEncoded(stopId)}`;
