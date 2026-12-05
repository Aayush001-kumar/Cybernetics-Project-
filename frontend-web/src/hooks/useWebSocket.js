'use client';

import { useEffect, useRef, useState } from 'react';
import { WS_URL } from '../lib/constants';

export function useWebSocket(token, onEvent) {
  const [connected, setConnected] = useState(false);
  const handlerRef = useRef(onEvent);
  handlerRef.current = onEvent;

  useEffect(() => {
    if (!WS_URL || !token) return undefined;

    let ws;
    try {
      ws = new WebSocket(`${WS_URL}?token=${encodeURIComponent(token)}`);
      ws.onopen = () => setConnected(true);
      ws.onclose = () => setConnected(false);
      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data);
          handlerRef.current?.(data);
        } catch {
          // ignore non-JSON ping frames
        }
      };
    } catch {
      setConnected(false);
    }

    return () => {
      if (ws && ws.readyState <= 1) {
        ws.close();
      }
    };
  }, [token]);

  return { connected };
}
