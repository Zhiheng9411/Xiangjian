-- WeChat mini program identities and bearer sessions. Web accounts are never merged implicitly.
CREATE TABLE IF NOT EXISTS mini_identities (
 appid text NOT NULL,
 openid text NOT NULL,
 user_id text NOT NULL UNIQUE REFERENCES users ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (appid, openid)
);
CREATE TABLE IF NOT EXISTS mini_sessions (
 token_hash text PRIMARY KEY,
 user_id text NOT NULL REFERENCES users ON DELETE CASCADE,
 appid text NOT NULL,
 openid text NOT NULL,
 expires_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mini_sessions_exp_idx ON mini_sessions(expires_at);
CREATE INDEX IF NOT EXISTS mini_sessions_user_idx ON mini_sessions(user_id);