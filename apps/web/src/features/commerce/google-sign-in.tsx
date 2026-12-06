'use client';

import Script from 'next/script';
import React, { useRef, useState } from 'react';

interface GoogleIdentity {
  initialize(options: { client_id: string; callback: (result: { credential: string }) => void }): void;
  renderButton(element: HTMLElement, options: { type: string; theme: string; size: string; width: number; locale: string }): void;
}

export function GoogleSignIn({ onCredential }: { onCredential: (credential: string) => void }) {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const button = useRef<HTMLDivElement>(null);
  const latestCallback = useRef(onCredential);
  latestCallback.current = onCredential;
  const [failed, setFailed] = useState(false);
  if (!clientId) return null;

  return (
    <div className="auth-google">
      <span>hoặc</span>
      <div ref={button} />
      {failed && <p role="status">Google hiện không tải được. Bạn có thể dùng email.</p>}
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onError={() => setFailed(true)}
        onReady={() => {
          const identity = (window as Window & { google?: { accounts: { id: GoogleIdentity } } }).google?.accounts.id;
          if (!identity || !button.current) return;
          identity.initialize({ client_id: clientId, callback: ({ credential }) => latestCallback.current(credential) });
          button.current.replaceChildren();
          identity.renderButton(button.current, { type: 'standard', theme: 'outline', size: 'large', width: Math.min(340, button.current.clientWidth), locale: 'vi' });
        }}
      />
    </div>
  );
}
