
import { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';

export interface RealtimeFallbackOptions {
  supabase: SupabaseClient;
  channelName: string;
  table: string;
  schema?: string;
  event?: 'INSERT' | 'UPDATE' | 'DELETE' | '*';
  filter?: string;
  onDataChange: (payload?: any) => void;
  pollFn?: () => Promise<void> | void;
  pollIntervalMs?: number;
}

export interface RealtimeSubscriptionHandle {
  unsubscribe: () => void;
  refetchNow: () => void;
  isRealtimeActive: () => boolean;
}

export function subscribeWithFallback(
  options: RealtimeFallbackOptions
): RealtimeSubscriptionHandle {
  const {
    supabase,
    channelName,
    table,
    schema = 'public',
    event = '*',
    filter,
    onDataChange,
    pollFn,
    pollIntervalMs = 12000,
  } = options;

  let channel: RealtimeChannel | null = null;
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let isRealtimeConnected = false;
  let isUnmounted = false;
  let pollInProgress = false;

  // Prevent overlapping fallback requests.
  const runPoll = async () => {
    if (!pollFn || isUnmounted || isRealtimeConnected || pollInProgress) {
      return;
    }

    pollInProgress = true;

    try {
      await pollFn();
    } catch (err) {
      console.warn(`[Realtime Admin] Poll failed for "${table}":`, err);
    } finally {
      pollInProgress = false;
    }
  };

  const startPolling = () => {
    if (pollTimer || isUnmounted || !pollFn) return;

    // Fetch immediately when fallback becomes necessary.
    void runPoll();

    pollTimer = setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) {
        void runPoll();
      }
    }, pollIntervalMs);
  };

  const stopPolling = () => {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  const initChannel = () => {
    if (isUnmounted) return;

    try {
      if (channel) {
        try {
          supabase.removeChannel(channel);
        } catch (_) {}
      }

      const channelBuilder = supabase.channel(channelName);

      const changeConfig: any = {
        event,
        schema,
        table,
      };

      if (filter) {
        changeConfig.filter = filter;
      }

      channel = channelBuilder
        .on('postgres_changes', changeConfig, (payload) => {
          onDataChange(payload);
        })
        .subscribe((status, err) => {
          if (isUnmounted) return;

          if (status === 'SUBSCRIBED') {
            isRealtimeConnected = true;
            stopPolling();

            console.log(
              `[Realtime Admin] Active for table "${table}" (Channel: ${channelName})`
            );
          } else if (
            status === 'CHANNEL_ERROR' ||
            status === 'TIMED_OUT' ||
            status === 'CLOSED' ||
            err
          ) {
            isRealtimeConnected = false;

            console.warn(
              `[Realtime Admin Fallback] Realtime unavailable for "${table}" (${status}). Switching to HTTPS polling.`
            );

            startPolling();
          }
        });
    } catch (err) {
      console.warn(
        `[Realtime Admin Fallback] Exception initializing channel "${channelName}":`,
        err
      );

      isRealtimeConnected = false;
      startPolling();
    }
  };

  initChannel();

  const handleVisibilityChange = () => {
    if (
      typeof document !== 'undefined' &&
      !document.hidden &&
      !isRealtimeConnected
    ) {
      void runPoll();
    }
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }

  return {
    unsubscribe: () => {
      isUnmounted = true;
      stopPolling();

      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }

      if (channel) {
        try {
          supabase.removeChannel(channel);
        } catch (_) {}

        channel = null;
      }
    },

    refetchNow: () => {
      // Explicit manual refetch is allowed even when Realtime is active.
      if (pollFn && !isUnmounted && !pollInProgress) {
        void (async () => {
          pollInProgress = true;
          try {
            await pollFn();
          } catch (err) {
            console.warn(`[Realtime Admin] Manual refetch failed for "${table}":`, err);
          } finally {
            pollInProgress = false;
          }
        })();
      }
    },

    isRealtimeActive: () => isRealtimeConnected,
  };
}
