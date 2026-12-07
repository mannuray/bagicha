import { canUsePlantChat } from './plant-chat-policy';

describe('plant chat access', () => {
  it('lets in an account an admin turned plant chat on for', () => {
    expect(canUsePlantChat({ plant_chat_access: true })).toBe(true);
  });

  it('keeps out every other account', () => {
    expect(canUsePlantChat({ plant_chat_access: false })).toBe(false);
  });
});
