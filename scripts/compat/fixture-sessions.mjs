import path from 'node:path';

// The Session interface moved apart from its concrete store in DSH 0.3.
// Use the same backend as the Web preset and let the Host validate the log.
export async function fixtureSessions(ctx, load, home) {
  const jsonl = await load('@deepseek-ai/dsh-session-persistence-jsonl');
  const root = path.join(home, '.dsh', 'sessions');
  const { Session } = await load('@deepseek-ai/dsh-session');
  if (typeof Session?.create === 'function') {
    await ctx.plugin(jsonl.default ?? jsonl, { root });
    return async header => {
      const session = Session.create(header.id);
      return {
        session,
        async save() {
          const events = session.snapshotEvents();
          const handle = await ctx.sessionPersistence.create(header);
          try { await handle.append(events); }
          finally { await handle.close(); }
          return events;
        },
      };
    };
  }
  const { Session: StoreSession } = await load('@deepseek-ai/dsh-session-store');
  const persisted = await load('@deepseek-ai/dsh-session-data-persisted');
  await ctx.plugin(jsonl, { root }).await();
  await ctx.plugin(persisted.default).await();
  return async header => {
    const data = await ctx.sessionData.create(header);
    return {
      session: StoreSession.fromData(data, { mode: 'create' }),
      async save() {
        try {
          await data.flush();
          return await data.readEvents();
        } finally { await data.close(); }
      },
    };
  };
}
