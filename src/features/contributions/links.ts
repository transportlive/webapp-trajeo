/** Where the owner invites people, by hand. Nothing here speaks to GitHub: the browser of the moderator does. */
export const GITHUB_ORGANISATION = 'https://github.com/transportlive';

/** The server only keeps letters, digits and hyphens. Checked again: this becomes an address. */
export function githubProfile(name: string): string | null {
  return /^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$/.test(name) && name.length <= 39 ? `https://github.com/${name}` : null;
}

/** No subject nor text: an address could otherwise bring its own. */
export const mailAddress = (email: string) => `mailto:${encodeURIComponent(email).replace('%40', '@')}`;
