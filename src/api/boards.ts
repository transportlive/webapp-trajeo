import type { Board, BoardContent, BoardData, BoardList, NewBoardLink, ShownBoard } from '@/models/board';
import { id, request } from './client';
import type { Signal } from './client';

const LIST = '/v1/me/boards';

/** For merchants and administrations. */
export const boardsApi = {
  boards: (signal?: Signal) => request<BoardList>(LIST, { auth: true, signal }),
  board: (boardId: string, signal?: Signal) => request<Board>(`${LIST}/${id(boardId)}`, { auth: true, signal }),
  createBoard: (body: { name: string; content: BoardContent }) => request<Board>(LIST, { method: 'POST', body, auth: true }),
  changeBoard: (boardId: string, body: { name: string; content: BoardContent }) => request<Board>(`${LIST}/${id(boardId)}`, { method: 'PUT', body, auth: true }),
  deleteBoard: (boardId: string) => request<void>(`${LIST}/${id(boardId)}`, { method: 'DELETE', auth: true }),
  previewBoard: (content: BoardContent, signal?: Signal) =>
    request<{ data: BoardData }>(`${LIST}/preview`, { method: 'POST', body: { content }, auth: true, signal }),
  makeBoardLink: (boardId: string) => request<NewBoardLink>(`${LIST}/${id(boardId)}/link`, { method: 'POST', auth: true }),
  revokeBoardLink: (boardId: string) => request<void>(`${LIST}/${id(boardId)}/link`, { method: 'DELETE', auth: true }),
  /** For a screen: the secret of its link opens this board and nothing else. No session is read nor needed. */
  display: (secret: string, signal?: Signal) => request<ShownBoard>('/v1/display', { headers: { Authorization: `Bearer ${secret}` }, signal }),
};
