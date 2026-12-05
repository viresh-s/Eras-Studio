'use server';

import { requireAuth } from '@/lib/security/authGuard';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { sanitizeText, sanitizeClientError } from '@/lib/security/validators';
import { securityLogger } from '@/lib/security/logger';
import { createNotification } from './notificationActions';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

export interface ChatActionResult {
  success: boolean;
  chatId?: string;
  error?: string;
}

const createChatSchema = z.object({
  artworkId: z.string().uuid('Invalid artwork ID'),
  guestId: z.string().uuid('Invalid guest ID').optional(),
  creatorId: z.string().uuid('Invalid creator ID'),
  initialMessage: z.string().min(1, 'Message cannot be empty').max(1000, 'Message too long'),
});

const sendMessageSchema = z.object({
  chatId: z.string().uuid('Invalid chat ID'),
  senderId: z.string().uuid('Invalid sender ID').optional(),
  content: z.string().min(1, 'Message cannot be empty').max(2000, 'Message too long'),
});

const chatIdSchema = z.object({
  chatId: z.string().uuid('Invalid chat ID'),
});

const deleteMessageSchema = z.object({
  messageId: z.string().uuid('Invalid message ID'),
});

function sanitizeChatMessageContent(rawContent: string): string {
  const trimmed = rawContent.trim();
  if (trimmed.startsWith('{"_reply"')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && parsed._reply && typeof parsed.text === 'string') {
        const cleanText = sanitizeText(parsed.text, 1500);
        if (!cleanText) return '';
        return JSON.stringify({
          _reply: {
            id: typeof parsed._reply.id === 'string' ? parsed._reply.id.slice(0, 100) : '',
            name: sanitizeText(parsed._reply.name, 120),
            snippet: sanitizeText(parsed._reply.snippet, 160),
          },
          text: cleanText,
        });
      }
    } catch {
      // Fallback to plain text sanitization below
    }
  }
  return sanitizeText(rawContent, 2000);
}

async function notifySafe(
  userId: string,
  title: string,
  message: string,
  type: 'INTEREST_RAISED' | 'INTEREST_ACCEPTED' | 'INTEREST_REJECTED' | 'COR_REQUEST_APPROVED' | 'COR_REQUEST_REJECTED' | 'SYSTEM_ALERT',
  link?: string
): Promise<void> {
  try {
    await createNotification(userId, title, message, type, link);
  } catch (err) {
    console.warn('Non-blocking notification error:', err);
  }
}

export async function createChatSession(
  artworkId: string,
  _optionalGuestId: string,
  creatorId: string,
  initialMessage: string
): Promise<ChatActionResult> {
  try {
    // 1. Strict Server Authentication
    const { user, supabase } = await requireAuth({ requireActive: true });

    // 2. Rate Limiting for Chat Requests
    const rateLimit = checkRateLimit(`chat:create:${user.id}`, {
      maxRequests: 10,
      windowSeconds: 900,
    });
    if (!rateLimit.allowed) {
      securityLogger.alert('RATE_LIMIT_EXCEEDED_CHAT_CREATE', { userId: user.id });
      return {
        success: false,
        error: 'Too many interest requests. Please wait a few minutes before submitting another.',
      };
    }

    // 3. Schema Validation
    const parsed = createChatSchema.safeParse({ artworkId, creatorId, initialMessage });
    if (!parsed.success) {
      const issues = (parsed.error.issues || []).map((e) => e.message).join(', ');
      return { success: false, error: issues || 'Invalid request details.' };
    }

    // 4. Sanitize Message
    const sanitizedMessage = sanitizeText(initialMessage, 1000);
    if (!sanitizedMessage) {
      return { success: false, error: 'Message cannot be empty.' };
    }

    // 5. Check if chat already exists
    const { data: existingChat } = await supabase
      .from('inquiries_chats')
      .select('id, status, created_at')
      .eq('artwork_id', artworkId)
      .eq('guest_id', user.id)
      .maybeSingle();

    let chatId: string;

    if (existingChat) {
      chatId = existingChat.id;

      const isExpired =
        existingChat.status === 'Pending' &&
        (Date.now() - new Date(existingChat.created_at).getTime()) / (1000 * 60 * 60 * 24) > 5;

      if (existingChat.status === 'Rejected' || existingChat.status === 'Closed' || isExpired) {
        const { error: renewError } = await supabase
          .from('inquiries_chats')
          .update({ status: 'Pending', created_at: new Date().toISOString() })
          .eq('id', chatId);

        if (renewError) {
          securityLogger.alert('CHAT_RENEW_ERROR', { userId: user.id, error: renewError.message });
          return { success: false, error: 'Failed to renew your inquiry. Please try again.' };
        }

        await supabase.from('messages').delete().eq('chat_id', chatId);

        await notifySafe(
          creatorId,
          'Interest Renewed',
          'A collector has renewed their interest in your artwork.',
          'INTEREST_RAISED',
          `/messages?chatId=${chatId}`
        );
      }
    } else {
      // Insert new chat with server-enforced guest identity
      const { data: newChat, error: chatError } = await supabase
        .from('inquiries_chats')
        .insert({
          artwork_id: artworkId,
          guest_id: user.id,
          creator_id: creatorId,
          status: 'Pending',
        })
        .select('id')
        .single();

      if (chatError || !newChat) {
        securityLogger.alert('CHAT_CREATE_ERROR', { userId: user.id, error: chatError?.message });
        return { success: false, error: 'Failed to create inquiry. Please try again.' };
      }
      chatId = newChat.id;

      await notifySafe(
        creatorId,
        'New Interest Received',
        'A collector is interested in one of your artworks.',
        'INTEREST_RAISED',
        `/messages?chatId=${chatId}`
      );
    }

    // Send first message
    const { error: msgError } = await supabase.from('messages').insert({
      chat_id: chatId,
      sender_id: user.id,
      content: sanitizedMessage,
    });

    if (msgError) {
      securityLogger.alert('CHAT_INITIAL_MSG_ERROR', { chatId, userId: user.id, error: msgError.message });
      return { success: false, error: 'Failed to send initial message. Please try again.' };
    }

    securityLogger.info('CHAT_SESSION_CREATED', { chatId, guestId: user.id, creatorId });
    return { success: true, chatId };
  } catch (err) {
    console.error('createChatSession error:', err);
    return {
      success: false,
      error: sanitizeClientError(err, 'Failed to send request. Please try again.'),
    };
  }
}

export async function sendMessage(
  chatId: string,
  _optionalSenderId: string,
  content: string
): Promise<ChatActionResult> {
  try {
    // 1. Strict Server Authentication
    const { user, supabase } = await requireAuth({ requireActive: true });

    // 2. Rate Limiting for Chat Messages (60 msgs / min)
    const rateLimit = checkRateLimit(`message:send:${user.id}`, {
      maxRequests: 60,
      windowSeconds: 60,
    });
    if (!rateLimit.allowed) {
      securityLogger.alert('RATE_LIMIT_EXCEEDED_MESSAGE_SEND', { userId: user.id });
      return { success: false, error: 'Message rate limit reached. Please slow down.' };
    }

    // 3. Validate Inputs
    const parsed = sendMessageSchema.safeParse({ chatId, content });
    if (!parsed.success) {
      const issues = (parsed.error.issues || []).map((e) => e.message).join(', ');
      return { success: false, error: issues || 'Invalid message.' };
    }

    // 4. Verify Participation & Chat Status
    const { data: chat, error: chatError } = await supabase
      .from('inquiries_chats')
      .select('id, guest_id, creator_id, status')
      .eq('id', chatId)
      .single();

    if (chatError || !chat) {
      securityLogger.alert('MESSAGE_SEND_UNKNOWN_CHAT', { chatId, userId: user.id });
      return { success: false, error: 'Chat session not found.' };
    }

    const isParticipant = chat.guest_id === user.id || chat.creator_id === user.id;
    if (!isParticipant) {
      securityLogger.alert('UNAUTHORIZED_CHAT_INJECTION_ATTEMPT', { chatId, userId: user.id });
      return { success: false, error: 'You are not authorized to send messages in this chat.' };
    }

    if (chat.status !== 'Active' && chat.status !== 'Pending') {
      return { success: false, error: 'This chat session is no longer active.' };
    }

    // 5. Sanitize Content (preserving reply envelope safely)
    const sanitizedContent = sanitizeChatMessageContent(content);
    if (!sanitizedContent) {
      return { success: false, error: 'Message cannot be empty.' };
    }

    // 6. Insert Message
    const { error } = await supabase.from('messages').insert({
      chat_id: chatId,
      sender_id: user.id,
      content: sanitizedContent,
    });

    if (error) {
      securityLogger.alert('MESSAGE_INSERT_ERROR', { chatId, userId: user.id, error: error.message });
      return { success: false, error: 'Failed to send message. Please try again.' };
    }

    return { success: true };
  } catch (err) {
    console.error('sendMessage error:', err);
    return {
      success: false,
      error: sanitizeClientError(err, 'Failed to send message. Please try again.'),
    };
  }
}

export async function acceptChatRequest(chatId: string): Promise<ChatActionResult> {
  try {
    const { user, supabase } = await requireAuth({ requireActive: true });

    const parsed = chatIdSchema.safeParse({ chatId });
    if (!parsed.success) {
      const issues = (parsed.error.issues || []).map((e) => e.message).join(', ');
      return { success: false, error: issues || 'Invalid chat ID.' };
    }

    const { data: chatData, error: fetchError } = await supabase
      .from('inquiries_chats')
      .select('guest_id, creator_id, artworks(title)')
      .eq('id', chatId)
      .single();

    if (fetchError || !chatData) {
      return { success: false, error: 'Chat not found.' };
    }

    if (chatData.creator_id !== user.id) {
      securityLogger.alert('UNAUTHORIZED_CHAT_ACCEPT_ATTEMPT', { chatId, userId: user.id });
      return { success: false, error: 'Only the artwork creator can accept this request.' };
    }

    const { error } = await supabase
      .from('inquiries_chats')
      .update({ status: 'Active' })
      .eq('id', chatId);

    if (error) {
      securityLogger.alert('CHAT_ACCEPT_ERROR', { chatId, userId: user.id, error: error.message });
      return { success: false, error: 'Failed to accept chat.' };
    }

    securityLogger.info('CHAT_ACCEPTED', { chatId, creatorId: user.id });

    const artworkObj = Array.isArray(chatData.artworks) ? chatData.artworks[0] : chatData.artworks;
    const artworkTitle = (artworkObj as { title?: string } | null)?.title || 'an artwork';
    await notifySafe(
      chatData.guest_id,
      'Interest Accepted',
      `Your interest in ${artworkTitle} was accepted! You can now message the creator.`,
      'INTEREST_ACCEPTED',
      `/messages?chatId=${chatId}`
    );

    revalidatePath('/messages');
    return { success: true, chatId };
  } catch (err) {
    console.error('acceptChatRequest error:', err);
    return {
      success: false,
      error: sanitizeClientError(err, 'Failed to accept request. Please try again.'),
    };
  }
}

export async function rejectChatRequest(chatId: string): Promise<ChatActionResult> {
  try {
    const { user, supabase } = await requireAuth({ requireActive: true });

    const parsed = chatIdSchema.safeParse({ chatId });
    if (!parsed.success) {
      const issues = (parsed.error.issues || []).map((e) => e.message).join(', ');
      return { success: false, error: issues || 'Invalid chat ID.' };
    }

    const { data: chatData, error: fetchError } = await supabase
      .from('inquiries_chats')
      .select('guest_id, creator_id, artworks(title)')
      .eq('id', chatId)
      .single();

    if (fetchError || !chatData) {
      return { success: false, error: 'Chat not found.' };
    }

    if (chatData.creator_id !== user.id) {
      securityLogger.alert('UNAUTHORIZED_CHAT_REJECT_ATTEMPT', { chatId, userId: user.id });
      return { success: false, error: 'Only the artwork creator can decline this request.' };
    }

    const { error } = await supabase
      .from('inquiries_chats')
      .update({ status: 'Rejected' })
      .eq('id', chatId);

    if (error) {
      securityLogger.alert('CHAT_REJECT_ERROR', { chatId, userId: user.id, error: error.message });
      return { success: false, error: 'Failed to decline chat.' };
    }

    securityLogger.info('CHAT_REJECTED', { chatId, creatorId: user.id });

    const artworkObj = Array.isArray(chatData.artworks) ? chatData.artworks[0] : chatData.artworks;
    const artworkTitle = (artworkObj as { title?: string } | null)?.title || 'an artwork';
    await notifySafe(
      chatData.guest_id,
      'Interest Declined',
      `The creator is not proceeding with your interest in ${artworkTitle} at this time.`,
      'INTEREST_REJECTED',
      '/messages'
    );

    revalidatePath('/messages');
    return { success: true, chatId };
  } catch (err) {
    console.error('rejectChatRequest error:', err);
    return {
      success: false,
      error: sanitizeClientError(err, 'Failed to decline request. Please try again.'),
    };
  }
}

export async function deleteMessage(messageId: string): Promise<ChatActionResult> {
  try {
    // 1. Strict Server Authentication
    const { user, supabase } = await requireAuth({ requireActive: true });

    const parsed = deleteMessageSchema.safeParse({ messageId });
    if (!parsed.success) {
      const issues = (parsed.error.issues || []).map((e) => e.message).join(', ');
      return { success: false, error: issues || 'Invalid message ID.' };
    }

    // 2. Fetch message to verify ownership
    const { data: message, error: fetchError } = await supabase
      .from('messages')
      .select('id, sender_id, chat_id')
      .eq('id', messageId)
      .single();

    if (fetchError || !message) {
      return { success: false, error: 'Message not found.' };
    }

    // 3. Strictly enforce that only the author can delete their own message
    if (message.sender_id !== user.id) {
      securityLogger.alert('UNAUTHORIZED_MESSAGE_DELETE_ATTEMPT', { messageId, userId: user.id });
      return { success: false, error: 'You are only authorized to delete your own messages.' };
    }

    // 4. Delete the message
    const { error: deleteError } = await supabase
      .from('messages')
      .delete()
      .eq('id', messageId);

    if (deleteError) {
      securityLogger.alert('MESSAGE_DELETE_ERROR', { messageId, userId: user.id, error: deleteError.message });
      return { success: false, error: 'Failed to delete message.' };
    }

    securityLogger.info('MESSAGE_DELETED', { messageId, userId: user.id });
    return { success: true };
  } catch (err) {
    console.error('deleteMessage error:', err);
    return {
      success: false,
      error: sanitizeClientError(err, 'Failed to delete message.'),
    };
  }
}
