import { allowedPlantChatUsers, canUsePlantChat } from './plant-chat-access';

describe('plant chat access', () => {
  it('lets in a user on the allow-list', () => {
    expect(canUsePlantChat({ id: 'u1' }, new Set(['u1']))).toBe(true);
  });

  it('keeps out everyone else, and everyone when the list is empty', () => {
    expect(canUsePlantChat({ id: 'u2' }, new Set(['u1']))).toBe(false);
    expect(canUsePlantChat({ id: 'u1' }, new Set())).toBe(false);
  });

  it('reads the allow-list setting as comma-separated ids, ignoring blanks', () => {
    expect([...allowedPlantChatUsers(' a, ,b ')]).toEqual(['a', 'b']);
    expect(allowedPlantChatUsers(undefined).size).toBe(0);
  });
});
