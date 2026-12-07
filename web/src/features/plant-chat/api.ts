import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useApi } from '../../lib/api';
import { queryKeys } from '../../lib/query-keys';
import { createRetryKey } from '../../lib/retry-key';
import { staleAfter, useInvalidate } from '../../lib/stale';
import { plantChatListSchema, plantChatSchema, proposalSchema, type PlantChat, type Proposal, type ReminderEdits } from './schemas';

/** One chat with its turns and cards. */
export function usePlantChat(chatId: string | undefined) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.plantChats.detail(chatId ?? ''),
    queryFn: () => api.get(`/plant-chats/${chatId}`, plantChatSchema),
    enabled: Boolean(chatId),
  });
}

/** A plant's past chats, newest first. */
export function usePlantChats(plantId: string) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.plantChats.list(plantId),
    queryFn: () => api.get(`/plants/${plantId}/chats`, plantChatListSchema),
  });
}

export interface ChatMessage {
  chatId?: string;
  text: string;
  photoKeys: string[];
}

/**
 * Sends one message (starting a chat when there is no id) and returns the chat
 * with the AI's reply. A retry of the same message after a timeout is answered
 * once, so it isn't counted or replied to twice.
 */
export function useSendChatMessage(plantId: string) {
  const api = useApi();
  const client = useQueryClient();
  const invalidate = useInvalidate();
  const [retry] = useState(createRetryKey);
  return useMutation({
    mutationFn: (m: ChatMessage) => {
      const body = { ...(m.chatId ? { chat_id: m.chatId } : {}), text: m.text, photo_keys: m.photoKeys };
      return api.send('POST', `/plants/${plantId}/chats/messages`, body, plantChatSchema, {
        idempotencyKey: retry.keyFor({ plantId, body }),
      });
    },
    onSuccess: (chat) => {
      retry.done();
      client.setQueryData(queryKeys.plantChats.detail(chat.id), chat);
      invalidate([queryKeys.plantChats.list(plantId)]);
    },
  });
}

/** Puts the card's new state into the cached chat, so it changes without a refetch. */
function useReplaceCard(chatId: string) {
  const client = useQueryClient();
  return (card: Proposal) =>
    client.setQueryData<PlantChat>(queryKeys.plantChats.detail(chatId), (chat) =>
      chat ? { ...chat, proposals: chat.proposals.map((p) => (p.id === card.id ? card : p)) } : chat,
    );
}

/** Saves what a card suggests; a reminder may carry the gardener's edits. */
export function useAcceptProposal(chatId: string) {
  const api = useApi();
  const client = useQueryClient();
  const invalidate = useInvalidate();
  const replace = useReplaceCard(chatId);
  const [retry] = useState(createRetryKey);
  return useMutation({
    mutationFn: ({ proposalId, edits = {} }: { proposalId: string; edits?: ReminderEdits }) =>
      api.send('POST', `/plant-chats/${chatId}/proposals/${proposalId}/accept`, edits, proposalSchema, {
        idempotencyKey: retry.keyFor({ chatId, proposalId, edits }),
      }),
    onSuccess: (card) => {
      retry.done();
      const plantId = client.getQueryData<PlantChat>(queryKeys.plantChats.detail(chatId))?.plant_id;
      replace(card);
      if (plantId) invalidate(staleAfter.chatCard(card.kind, plantId));
    },
  });
}

export function useDismissProposal(chatId: string) {
  const api = useApi();
  const replace = useReplaceCard(chatId);
  const [retry] = useState(createRetryKey);
  return useMutation({
    mutationFn: (proposalId: string) =>
      api.send('POST', `/plant-chats/${chatId}/proposals/${proposalId}/dismiss`, {}, proposalSchema, {
        idempotencyKey: retry.keyFor({ chatId, proposalId }),
      }),
    onSuccess: (card) => {
      retry.done();
      replace(card);
    },
  });
}
