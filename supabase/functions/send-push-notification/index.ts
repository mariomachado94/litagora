import { createClient } from 'npm:@supabase/supabase-js@2';

type WebhookPayload = {
  record?: Record<string, unknown>;
  table?: string;
  type?: string;
};

type PushToken = {
  expo_push_token: string;
};

type ExpoPushTicket = {
  details?: {
    error?: string;
  };
  status?: string;
};

const corsHeaders = {
  'Access-Control-Allow-Headers': 'authorization, content-type',
  'Access-Control-Allow-Origin': '*',
};

function textValue(value: unknown) {
  return typeof value === 'string' ? value : null;
}

function previewMessage(body: string) {
  const normalizedBody = body.replace(/\s+/g, ' ').trim();
  return normalizedBody.length > 90 ? `${normalizedBody.slice(0, 87)}...` : normalizedBody;
}

function previewChatMessage({
  body,
  messageType,
}: {
  body: string | null;
  messageType: string | null;
}) {
  if (body) {
    return previewMessage(body);
  }

  if (messageType === 'gif') {
    return 'Sent a GIF';
  }

  if (messageType === 'image') {
    return 'Sent a photo';
  }

  return 'Sent a message';
}

function notificationType(payload: WebhookPayload) {
  if (payload.table === 'connection_requests' && payload.type === 'INSERT') {
    return 'connection_request.created';
  }

  if (payload.table === 'messages' && payload.type === 'INSERT') {
    return 'message.created';
  }

  return textValue(payload.record?.notification_type);
}

async function countRecipientBadgeItems(
  supabase: ReturnType<typeof createClient>,
  recipientId: string,
) {
  const { data, error } = await supabase.rpc('count_badge_items_for_user', {
    p_user_id: recipientId,
  });

  if (error) {
    console.warn('Failed to count badge items.', {
      error: error.message,
      recipientId,
    });
    return 0;
  }

  return typeof data === 'number' ? data : 0;
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const webhookSecret = Deno.env.get('PUSH_WEBHOOK_SECRET');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const authorization = request.headers.get('authorization');

  if (!supabaseUrl || !serviceRoleKey) {
    return new Response('Supabase function environment is not configured.', {
      headers: corsHeaders,
      status: 500,
    });
  }

  const allowedAuthorizationHeaders = [
    ...(webhookSecret ? [`Bearer ${webhookSecret}`] : []),
    `Bearer ${serviceRoleKey}`,
  ];

  if (!authorization || !allowedAuthorizationHeaders.includes(authorization)) {
    console.warn('Rejected push webhook with invalid authorization header.');
    return new Response('Unauthorized', { headers: corsHeaders, status: 401 });
  }

  const payload = (await request.json()) as WebhookPayload;
  const record = payload.record ?? {};
  const type = notificationType(payload);
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  let recipientId: string | null = null;
  let senderId: string | null = null;
  let title = 'Litagora';
  let body = '';
  let data: Record<string, string> = {};

  if (type === 'connection_request.created') {
    if (record.status && record.status !== 'pending') {
      return Response.json({ sent: 0 }, { headers: corsHeaders });
    }

    recipientId = textValue(record.to_user_id);
    senderId = textValue(record.from_user_id);
    const requestId = textValue(record.id);

    if (!recipientId || !senderId || !requestId || recipientId === senderId) {
      return new Response('Invalid connection request payload.', {
        headers: corsHeaders,
        status: 400,
      });
    }

    const { data: senderProfile } = await supabase
      .from('profiles')
      .select('display_name')
      .eq('id', senderId)
      .maybeSingle();

    const senderName = senderProfile?.display_name ?? 'Someone';
    title = 'New connection request';
    body = `${senderName} sent you a connection request`;
    data = { type, requestId };
  } else if (type === 'message.created') {
    const matchId = textValue(record.match_id);
    senderId = textValue(record.sender_id);
    const messageId = textValue(record.id);
    const messageBody = textValue(record.body);
    const messageType = textValue(record.message_type) ?? 'text';

    if (!matchId || !senderId || !messageId) {
      return new Response('Invalid message payload.', { headers: corsHeaders, status: 400 });
    }

    const { data: match, error: matchError } = await supabase
      .from('matches')
      .select('user_a_id, user_b_id')
      .eq('id', matchId)
      .maybeSingle();

    if (matchError) {
      console.error('Failed to load match for message push.', {
        matchError,
        matchId,
        messageId,
        senderId,
      });
      return Response.json(
        {
          error: matchError.message,
          matchId,
          messageId,
          sent: 0,
          skipped: 'match lookup failed',
        },
        { headers: corsHeaders, status: 500 },
      );
    }

    if (!match) {
      console.warn('Skipping message push because match was not found.', {
        matchId,
        messageId,
        senderId,
      });
      return Response.json(
        {
          matchId,
          messageId,
          sent: 0,
          skipped: 'match not found',
        },
        { headers: corsHeaders },
      );
    }

    recipientId = match.user_a_id === senderId ? match.user_b_id : match.user_a_id;

    if (!recipientId || recipientId === senderId) {
      return new Response('Invalid message recipient.', { headers: corsHeaders, status: 400 });
    }

    const { data: senderProfile } = await supabase
      .from('profiles')
      .select('display_name')
      .eq('id', senderId)
      .maybeSingle();

    const senderName = senderProfile?.display_name ?? 'New message';
    title = senderName;
    body = previewChatMessage({ body: messageBody, messageType });
    data = { type, matchId, messageId };
  } else {
    console.log('Skipped unsupported push webhook event.', {
      table: payload.table,
      type: payload.type,
    });
    return Response.json({ sent: 0, skipped: 'unsupported event' }, { headers: corsHeaders });
  }

  console.log('Resolved push notification event.', {
    recipientId,
    senderId,
    type,
  });

  const { data: tokens, error: tokenError } = await supabase
    .from('push_tokens')
    .select('expo_push_token')
    .eq('user_id', recipientId)
    .eq('is_active', true);

  if (tokenError) {
    return new Response(tokenError.message, { headers: corsHeaders, status: 500 });
  }

  const pushTokens = ((tokens ?? []) as PushToken[]).map((token) => token.expo_push_token);

  if (pushTokens.length === 0) {
    console.log('No active push tokens for notification recipient.', { recipientId, type });
    return Response.json({ sent: 0 }, { headers: corsHeaders });
  }

  const badge = await countRecipientBadgeItems(supabase, recipientId);
  const messages = pushTokens.map((to) => ({
    to,
    title,
    body,
    badge,
    data,
    priority: 'high',
    sound: 'default',
  }));
  const expoAccessToken = Deno.env.get('EXPO_ACCESS_TOKEN');

  const expoResponse = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Accept-Encoding': 'gzip, deflate',
      'Content-Type': 'application/json',
      ...(expoAccessToken ? { Authorization: `Bearer ${expoAccessToken}` } : {}),
    },
    body: JSON.stringify(messages),
  });

  const expoResult = await expoResponse.json();

  if (!expoResponse.ok) {
    console.error('Expo push API rejected notification request.', {
      expoResult,
      status: expoResponse.status,
      type,
    });
    return Response.json(expoResult, { headers: corsHeaders, status: expoResponse.status });
  }

  const invalidTokens = (Array.isArray(expoResult.data) ? expoResult.data : [])
    .map((ticket: ExpoPushTicket, index: number) =>
      ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered'
        ? pushTokens[index]
        : null,
    )
    .filter((token: string | null): token is string => Boolean(token));

  if (invalidTokens.length > 0) {
    await supabase
      .from('push_tokens')
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .in('expo_push_token', invalidTokens);
  }

  console.log('Sent push notification request to Expo.', {
    deactivated: invalidTokens.length,
    expoResult,
    sent: pushTokens.length,
    type,
  });

  return Response.json(
    { deactivated: invalidTokens.length, sent: pushTokens.length },
    { headers: corsHeaders },
  );
});
