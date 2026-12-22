import {
  isBlockedPrivateHost,
  parseSafeExternalHttpsUrl,
  probeExternalObjectStoreDetailed,
  type ExternalObjectStoreConfig,
} from './object-storage';

export type ExternalDbProvider =
  | 'supabase'
  | 'neon'
  | 'planetscale'
  | 'tidb_serverless'
  | 'turso'
  | 'cloudflare_d1';

export type ExternalBucketProvider =
  | 'r2_s3'
  | 'backblaze_b2'
  | 'supabase_s3'
  | 'cos'
  | 'oss'
  | 's3';

export interface StoredExternalDbConfig {
  enabled: boolean;
  provider: ExternalDbProvider;
  label?: string;
  // Shared / provider fields
  projectUrl?: string;       // Supabase project URL
  databaseUrl?: string;      // Turso libsql:// or https://
  connectionString?: string; // Neon / Postgres / MySQL URI
  host?: string;             // Neon / PlanetScale / TiDB host
  port?: string;
  databaseName?: string;     // DB name or D1 databaseId
  accountId?: string;        // Cloudflare D1 REST accountId
  endpoint?: string;         // TiDB Data Service HTTP endpoint
  username?: string;         // DB username / PlanetScale / TiDB public key
  // Secret fields (encrypted at rest, never returned raw to client)
  apiKey?: string;           // Supabase anon/service_role key or Cloudflare API token
  authToken?: string;        // Turso auth token
  password?: string;         // Neon/PlanetScale/TiDB password/secret
}

export interface StoredExternalBucketConfig {
  enabled: boolean;
  preferExternal: boolean;
  provider: ExternalBucketProvider;
  label?: string;
  endpoint?: string;
  bucket?: string;
  region?: string;
  publicBaseUrl?: string;
  accessKeyId?: string;
  // Secret field (encrypted at rest, never returned raw to client)
  secretAccessKey?: string;
}

export interface ConnectorProbeState {
  configured: boolean;
  enabled: boolean;
  ok: boolean;
  provider: string | null;
  latencyMs?: number;
  httpStatus?: number;
  message: string;
  checkedAt?: number;
}

export interface StoredExternalConnectors {
  db: StoredExternalDbConfig;
  bucket: StoredExternalBucketConfig;
  lastStatus?: {
    db?: ConnectorProbeState;
    bucket?: ConnectorProbeState;
  };
  updatedAt?: number;
}

export const DEFAULT_CONNECTORS: StoredExternalConnectors = {
  db: {
    enabled: false,
    provider: 'supabase',
  },
  bucket: {
    enabled: false,
    preferExternal: false,
    provider: 'r2_s3',
    region: 'auto',
  },
};

const VALID_DB_PROVIDERS: ExternalDbProvider[] = [
  'supabase',
  'neon',
  'planetscale',
  'tidb_serverless',
  'turso',
  'cloudflare_d1',
];

const VALID_BUCKET_PROVIDERS: ExternalBucketProvider[] = [
  'r2_s3',
  'backblaze_b2',
  'supabase_s3',
  'cos',
  'oss',
  's3',
];

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function deriveAesKey(secret: string): Promise<CryptoKey> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return crypto.subtle.importKey('raw', hash, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

function getEncryptionSecret(env: any): string {
  const secret = String(env.ADMIN_SESSION_SECRET || '').trim();
  if (secret.length >= 16) return secret;
  const adminPassword = typeof env.ADMIN_PASSWORD === 'string' ? env.ADMIN_PASSWORD : String(env.ADMIN_PASSWORD ?? '');
  if (adminPassword.length >= 6) return `fox3:connector-aes:v1:${adminPassword}`;
  return '';
}

async function encryptPayload(env: any, data: StoredExternalConnectors): Promise<string> {
  const plain = JSON.stringify(data);
  const secret = getEncryptionSecret(env);
  if (!secret) {
    throw new Error('请先设置 ADMIN_PASSWORD（或可选的 ADMIN_SESSION_SECRET），以便加密保存外站连接凭据');
  }
  const key = await deriveAesKey(secret);
  const iv = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(12)));
  const plainBytes = new TextEncoder().encode(plain);
  const encrypted = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv.buffer },
      key,
      plainBytes.slice().buffer,
    ),
  );
  return `enc:v1:${bytesToBase64(iv)}:${bytesToBase64(encrypted)}`;
}

async function decryptPayload(env: any, stored: string): Promise<StoredExternalConnectors> {
  if (!stored) return structuredClone(DEFAULT_CONNECTORS);
  if (!stored.startsWith('enc:v1:')) {
    try {
      const parsed = JSON.parse(stored);
      return normalizeConnectorsShape(parsed);
    } catch {
      return structuredClone(DEFAULT_CONNECTORS);
    }
  }
  const parts = stored.split(':');
  if (parts.length !== 4) return structuredClone(DEFAULT_CONNECTORS);
  const secret = getEncryptionSecret(env);
  if (!secret) return structuredClone(DEFAULT_CONNECTORS);
  try {
    const iv = base64ToBytes(parts[2]);
    const cipherBytes = base64ToBytes(parts[3]);
    const key = await deriveAesKey(secret);
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv.buffer },
      key,
      cipherBytes.buffer,
    );
    const parsed = JSON.parse(new TextDecoder().decode(decrypted));
    return normalizeConnectorsShape(parsed);
  } catch {
    return structuredClone(DEFAULT_CONNECTORS);
  }
}

function normalizeConnectorsShape(raw: any): StoredExternalConnectors {
  const dbRaw = raw?.db && typeof raw.db === 'object' ? raw.db : {};
  const bucketRaw = raw?.bucket && typeof raw.bucket === 'object' ? raw.bucket : {};
  const dbProvider: ExternalDbProvider = VALID_DB_PROVIDERS.includes(dbRaw.provider) ? dbRaw.provider : 'supabase';
  const bucketProvider: ExternalBucketProvider = VALID_BUCKET_PROVIDERS.includes(bucketRaw.provider) ? bucketRaw.provider : 'r2_s3';

  return {
    db: {
      enabled: Boolean(dbRaw.enabled),
      provider: dbProvider,
      label: typeof dbRaw.label === 'string' ? dbRaw.label.trim().slice(0, 80) : '',
      projectUrl: typeof dbRaw.projectUrl === 'string' ? dbRaw.projectUrl.trim().slice(0, 400) : '',
      databaseUrl: typeof dbRaw.databaseUrl === 'string' ? dbRaw.databaseUrl.trim().slice(0, 400) : '',
      connectionString: typeof dbRaw.connectionString === 'string' ? dbRaw.connectionString.trim().slice(0, 800) : '',
      host: typeof dbRaw.host === 'string' ? dbRaw.host.trim().slice(0, 300) : '',
      port: typeof dbRaw.port === 'string' ? dbRaw.port.trim().slice(0, 10) : '',
      databaseName: typeof dbRaw.databaseName === 'string' ? dbRaw.databaseName.trim().slice(0, 200) : '',
      accountId: typeof dbRaw.accountId === 'string' ? dbRaw.accountId.trim().slice(0, 200) : '',
      endpoint: typeof dbRaw.endpoint === 'string' ? dbRaw.endpoint.trim().slice(0, 500) : '',
      username: typeof dbRaw.username === 'string' ? dbRaw.username.trim().slice(0, 200) : '',
      apiKey: typeof dbRaw.apiKey === 'string' ? dbRaw.apiKey.trim().slice(0, 2000) : '',
      authToken: typeof dbRaw.authToken === 'string' ? dbRaw.authToken.trim().slice(0, 2000) : '',
      password: typeof dbRaw.password === 'string' ? dbRaw.password.trim().slice(0, 2000) : '',
    },
    bucket: {
      enabled: Boolean(bucketRaw.enabled),
      preferExternal: Boolean(bucketRaw.preferExternal),
      provider: bucketProvider,
      label: typeof bucketRaw.label === 'string' ? bucketRaw.label.trim().slice(0, 80) : '',
      endpoint: typeof bucketRaw.endpoint === 'string' ? bucketRaw.endpoint.trim().slice(0, 400) : '',
      bucket: typeof bucketRaw.bucket === 'string' ? bucketRaw.bucket.trim().slice(0, 200) : '',
      region: typeof bucketRaw.region === 'string' ? bucketRaw.region.trim().slice(0, 100) : '',
      publicBaseUrl: typeof bucketRaw.publicBaseUrl === 'string' ? bucketRaw.publicBaseUrl.trim().slice(0, 400) : '',
      accessKeyId: typeof bucketRaw.accessKeyId === 'string' ? bucketRaw.accessKeyId.trim().slice(0, 300) : '',
      secretAccessKey: typeof bucketRaw.secretAccessKey === 'string' ? bucketRaw.secretAccessKey.trim().slice(0, 1000) : '',
    },
    lastStatus: raw?.lastStatus && typeof raw.lastStatus === 'object' ? raw.lastStatus : undefined,
    updatedAt: Number(raw?.updatedAt || 0) || undefined,
  };
}

function maskSecretHint(secret?: string): string {
  const s = String(secret || '').trim();
  if (!s) return '';
  if (s.length <= 4) return '••••';
  return `••••${s.slice(-4)}`;
}

export function redactConnectorsForClient(stored: StoredExternalConnectors) {
  const db = stored.db || DEFAULT_CONNECTORS.db;
  const bucket = stored.bucket || DEFAULT_CONNECTORS.bucket;

  // Mask embedded password inside PostgreSQL/MySQL URI before returning
  let maskedConnectionString = '';
  if (db.connectionString) {
    try {
      const normalized = db.connectionString.replace(/^(postgres|postgresql|mysql):\/\//i, 'https://');
      const u = new URL(normalized);
      if (u.password) u.password = '******';
      const schemeMatch = /^(postgres|postgresql|mysql):\/\//i.exec(db.connectionString);
      maskedConnectionString = (schemeMatch ? schemeMatch[0] : 'postgres://') + u.toString().replace(/^https:\/\//i, '');
    } catch {
      maskedConnectionString = '••••已加密保存';
    }
  }

  return {
    db: {
      enabled: db.enabled,
      provider: db.provider,
      label: db.label || '',
      projectUrl: db.projectUrl || '',
      databaseUrl: db.databaseUrl || '',
      host: db.host || '',
      port: db.port || '',
      databaseName: db.databaseName || '',
      accountId: db.accountId || '',
      endpoint: db.endpoint || '',
      username: db.username || '',
      hasConnectionString: Boolean(db.connectionString),
      connectionStringMask: maskedConnectionString,
      hasApiKey: Boolean(db.apiKey),
      apiKeyMask: maskSecretHint(db.apiKey),
      hasAuthToken: Boolean(db.authToken),
      authTokenMask: maskSecretHint(db.authToken),
      hasPassword: Boolean(db.password),
      passwordMask: maskSecretHint(db.password),
    },
    bucket: {
      enabled: bucket.enabled,
      preferExternal: bucket.preferExternal,
      provider: bucket.provider,
      label: bucket.label || '',
      endpoint: bucket.endpoint || '',
      bucket: bucket.bucket || '',
      region: bucket.region || '',
      publicBaseUrl: bucket.publicBaseUrl || '',
      accessKeyId: bucket.accessKeyId || '',
      hasSecretAccessKey: Boolean(bucket.secretAccessKey),
      secretAccessKeyMask: maskSecretHint(bucket.secretAccessKey),
    },
    lastStatus: stored.lastStatus || null,
    updatedAt: stored.updatedAt || null,
  };
}

async function ensureConnectorsTable(db: any): Promise<void> {
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS fox3_admin_connectors (
      id TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updatedAt INTEGER NOT NULL
    )`,
  ).run();
}

export async function loadStoredConnectors(env: any): Promise<StoredExternalConnectors> {
  if (env.DB) {
    try {
      await ensureConnectorsTable(env.DB);
      const row = await env.DB.prepare('SELECT value FROM fox3_admin_connectors WHERE id = ?').bind('default').first();
      if (row?.value) {
        return await decryptPayload(env, String(row.value));
      }
    } catch {}
  }
  const kv = env.KV || env.FOX3_KV;
  if (kv) {
    try {
      const raw = await kv.get('fox3_admin_connectors_default');
      if (raw) {
        return await decryptPayload(env, String(raw));
      }
    } catch {}
  }
  return structuredClone(DEFAULT_CONNECTORS);
}

export async function saveStoredConnectors(env: any, next: StoredExternalConnectors): Promise<'d1' | 'kv'> {
  const toSave: StoredExternalConnectors = { ...next, updatedAt: Date.now() };
  const serialized = await encryptPayload(env, toSave);
  if (env.DB) {
    await ensureConnectorsTable(env.DB);
    await env.DB.prepare(
      `INSERT INTO fox3_admin_connectors (id, value, updatedAt)
       VALUES ('default', ?, ?)
       ON CONFLICT(id) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt`,
    ).bind(serialized, Date.now()).run();
    return 'd1';
  }
  const kv = env.KV || env.FOX3_KV;
  if (kv) {
    await kv.put('fox3_admin_connectors_default', serialized);
    return 'kv';
  }
  throw new Error('需要绑定 Cloudflare D1 (DB) 或 KV 才能持久化保存外站接入凭据');
}

export function mergeConnectorPatch(existing: StoredExternalConnectors, incoming: any): StoredExternalConnectors {
  const norm = normalizeConnectorsShape(incoming);
  const clearSecrets = Boolean(incoming?.clearSecrets);

  const pickSecret = (incomingVal: string | undefined, prevVal: string | undefined, clearFlag?: boolean) => {
    if (clearFlag || clearSecrets) return '';
    if (incomingVal && incomingVal.trim().length > 0) return incomingVal.trim();
    return prevVal || '';
  };

  const mergedDb: StoredExternalDbConfig = {
    ...norm.db,
    connectionString: pickSecret(norm.db.connectionString, existing.db?.connectionString, Boolean(incoming?.db?.clearConnectionString)),
    apiKey: pickSecret(norm.db.apiKey, existing.db?.apiKey, Boolean(incoming?.db?.clearApiKey)),
    authToken: pickSecret(norm.db.authToken, existing.db?.authToken, Boolean(incoming?.db?.clearAuthToken)),
    password: pickSecret(norm.db.password, existing.db?.password, Boolean(incoming?.db?.clearPassword)),
  };

  const mergedBucket: StoredExternalBucketConfig = {
    ...norm.bucket,
    secretAccessKey: pickSecret(
      norm.bucket.secretAccessKey,
      existing.bucket?.secretAccessKey,
      Boolean(incoming?.bucket?.clearSecretAccessKey),
    ),
  };

  return {
    db: mergedDb,
    bucket: mergedBucket,
    lastStatus: existing.lastStatus,
    updatedAt: Date.now(),
  };
}

export function validateConnectorsInput(config: StoredExternalConnectors): string | null {
  const { db, bucket } = config;
  if (db.enabled) {
    if (db.provider === 'supabase') {
      if (!db.projectUrl || !parseSafeExternalHttpsUrl(db.projectUrl)) {
        return 'Supabase 项目地址必须是以 https:// 开头且非内网的有效 URL（例如 https://xxx.supabase.co）';
      }
      if (!db.apiKey) return '请填写 Supabase API Key (anon 或 service_role 密钥)';
    } else if (db.provider === 'turso') {
      const normalized = String(db.databaseUrl || '').replace(/^libsql:\/\//i, 'https://');
      if (!normalized || !parseSafeExternalHttpsUrl(normalized)) {
        return 'Turso 数据库地址必须是有效的 libsql:// 或 https:// 公网地址';
      }
      if (!db.authToken) return '请填写 Turso Auth Token';
    } else if (db.provider === 'neon') {
      if (db.connectionString) {
        try {
          const parsed = new URL(db.connectionString.replace(/^postgresql?:\/\//i, 'https://'));
          if (!parsed.hostname || isBlockedPrivateHost(parsed.hostname)) {
            return 'Neon 连接串主机名无效或属于禁止访问的内网地址';
          }
        } catch {
          return 'Neon 连接串格式无效（应类似 postgres://user:pass@ep-xxx.aws.neon.tech/neondb?sslmode=require）';
        }
      } else {
        if (!db.host || isBlockedPrivateHost(db.host)) return '请填写有效的 Neon Host（例如 ep-xxx.aws.neon.tech）';
        if (!db.databaseName || !db.username || !db.password) return '请完整填写 Neon 连接串，或填写 Host / 数据库名 / 用户名 / 密码';
      }
    } else if (db.provider === 'planetscale') {
      let host = db.host || '';
      if (!host && db.connectionString) {
        try {
          host = new URL(db.connectionString.replace(/^mysql:\/\//i, 'https://')).hostname;
        } catch {}
      }
      if (!host || isBlockedPrivateHost(host)) {
        return 'PlanetScale Host 无效（例如 aws.connect.psdb.cloud）';
      }
      if ((!db.username || !db.password) && !db.connectionString) {
        return '请填写 PlanetScale 用户名与密码（或完整 mysql:// 连接串）';
      }
    } else if (db.provider === 'tidb_serverless') {
      if (!db.endpoint || !parseSafeExternalHttpsUrl(db.endpoint)) {
        return 'TiDB Serverless HTTP Endpoint 必须是有效的 https:// 公网地址';
      }
      if (!db.username || !db.password) {
        return '请填写 TiDB Serverless API Public Key (用户名) 与 Private Key (密码)';
      }
    } else if (db.provider === 'cloudflare_d1') {
      const hasAnyRestField = Boolean(db.accountId || db.databaseName || db.apiKey);
      if (hasAnyRestField && (!db.accountId || !db.databaseName || !db.apiKey)) {
        return '配置外部 Cloudflare D1 REST API 时，Account ID、Database ID 与 API Token 需全部填写（若仅检测本站点原生绑定 DB 可全部留空）';
      }
    }
  }

  if (bucket.enabled) {
    if (!bucket.bucket) return '请填写对象存储 Bucket 名称';
    if (!bucket.accessKeyId || !bucket.secretAccessKey) return '请填写对象存储 AccessKey ID 与 SecretAccessKey';
    if (bucket.provider === 'r2_s3' || bucket.provider === 'backblaze_b2' || bucket.provider === 'supabase_s3' || bucket.provider === 's3') {
      if (!bucket.endpoint || !parseSafeExternalHttpsUrl(bucket.endpoint)) {
        return 'S3 兼容存储桶必须填写以 https:// 开头且非内网的 Endpoint URL';
      }
    } else if (bucket.provider === 'cos' || bucket.provider === 'oss') {
      if (!bucket.region) return `请填写 ${bucket.provider.toUpperCase()} 地域代码（例如 ap-guangzhou 或 cn-hangzhou）`;
    }
    if (bucket.publicBaseUrl && !parseSafeExternalHttpsUrl(bucket.publicBaseUrl)) {
      return '自定义公网访问域名必须是有效的 https:// 地址';
    }
  }
  return null;
}

export function connectorToObjectStoreConfig(bucket: StoredExternalBucketConfig): ExternalObjectStoreConfig | null {
  if (!bucket || !bucket.enabled || !bucket.bucket || !bucket.accessKeyId || !bucket.secretAccessKey) {
    return null;
  }
  if (bucket.provider === 'cos' || bucket.provider === 'oss') {
    if (!bucket.region) return null;
    return {
      provider: bucket.provider,
      bucket: bucket.bucket,
      region: bucket.region,
      accessKeyId: bucket.accessKeyId,
      secretAccessKey: bucket.secretAccessKey,
    };
  }
  const safeEndpoint = parseSafeExternalHttpsUrl(bucket.endpoint || '');
  if (!safeEndpoint) return null;
  return {
    provider: 's3',
    bucket: bucket.bucket,
    region: bucket.region || 'auto',
    accessKeyId: bucket.accessKeyId,
    secretAccessKey: bucket.secretAccessKey,
    endpoint: safeEndpoint.toString().replace(/\/$/, ''),
  };
}

async function fetchWithTimeout(input: string, init: RequestInit, timeoutMs = 7000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal, redirect: 'manual' });
  } finally {
    clearTimeout(timer);
  }
}

export async function probeExternalDatabase(db: StoredExternalDbConfig, env: any): Promise<ConnectorProbeState> {
  const checkedAt = Date.now();
  if (!db || !db.enabled) {
    return {
      configured: false,
      enabled: false,
      ok: false,
      provider: db?.provider || null,
      message: '外站数据库尚未启用',
      checkedAt,
    };
  }

  const startedAt = Date.now();
  try {
    if (db.provider === 'cloudflare_d1') {
      if (!db.accountId && !db.databaseName && !db.apiKey) {
        if (!env.DB) {
          return {
            configured: true,
            enabled: true,
            ok: false,
            provider: 'cloudflare_d1',
            latencyMs: Date.now() - startedAt,
            message: '当前站点未绑定原生 D1（DB），且未填写外部 D1 REST API 参数',
            checkedAt,
          };
        }
        await env.DB.prepare('SELECT 1 AS ok').first();
        const latencyMs = Math.max(1, Date.now() - startedAt);
        return {
          configured: true,
          enabled: true,
          ok: true,
          provider: 'cloudflare_d1',
          latencyMs,
          message: `原生 D1 绑定 SELECT 1 探测成功 (${latencyMs}ms)`,
          checkedAt,
        };
      }

      const apiUrl = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(db.accountId || '')}/d1/database/${encodeURIComponent(db.databaseName || '')}/query`;
      const res = await fetchWithTimeout(apiUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${db.apiKey || ''}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ sql: 'SELECT 1 AS ok' }),
      });
      const latencyMs = Math.max(1, Date.now() - startedAt);
      const data = await res.json().catch(() => null) as any;
      if (res.ok && data?.success) {
        return {
          configured: true,
          enabled: true,
          ok: true,
          provider: 'cloudflare_d1',
          httpStatus: res.status,
          latencyMs,
          message: `Cloudflare D1 REST API SELECT 1 成功 (${latencyMs}ms)`,
          checkedAt,
        };
      }
      const errMsg = data?.errors?.[0]?.message || `HTTP ${res.status}`;
      return {
        configured: true,
        enabled: true,
        ok: false,
        provider: 'cloudflare_d1',
        httpStatus: res.status,
        latencyMs,
        message: `Cloudflare D1 探测失败：${String(errMsg).slice(0, 120)}`,
        checkedAt,
      };
    }

    if (db.provider === 'supabase') {
      const safeUrl = parseSafeExternalHttpsUrl(db.projectUrl || '');
      if (!safeUrl || !db.apiKey) {
        return { configured: false, enabled: true, ok: false, provider: 'supabase', message: '请先填写 Supabase Project URL 与 API Key', checkedAt };
      }
      const probeUrl = `${safeUrl.toString().replace(/\/$/, '')}/rest/v1/`;
      const res = await fetchWithTimeout(probeUrl, {
        method: 'GET',
        headers: {
          apikey: db.apiKey,
          Authorization: `Bearer ${db.apiKey}`,
          Accept: 'application/openapi+json, application/json',
        },
      });
      const latencyMs = Math.max(1, Date.now() - startedAt);
      if (res.ok) {
        return {
          configured: true,
          enabled: true,
          ok: true,
          provider: 'supabase',
          httpStatus: res.status,
          latencyMs,
          message: `Supabase PostgREST 连通并鉴权成功 (HTTP ${res.status} · ${latencyMs}ms)`,
          checkedAt,
        };
      }
      return {
        configured: true,
        enabled: true,
        ok: false,
        provider: 'supabase',
        httpStatus: res.status,
        latencyMs,
        message: res.status === 401 || res.status === 403
          ? `Supabase API Key 无效 (HTTP ${res.status})`
          : `Supabase 探测失败 (HTTP ${res.status})`,
        checkedAt,
      };
    }

    if (db.provider === 'turso') {
      const normalized = String(db.databaseUrl || '').replace(/^libsql:\/\//i, 'https://');
      const safeUrl = parseSafeExternalHttpsUrl(normalized);
      if (!safeUrl || !db.authToken) {
        return { configured: false, enabled: true, ok: false, provider: 'turso', message: '请先填写 Turso Database URL 与 Auth Token', checkedAt };
      }
      const pipelineUrl = `${safeUrl.toString().replace(/\/$/, '')}/v2/pipeline`;
      const res = await fetchWithTimeout(pipelineUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${db.authToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: [
            { type: 'execute', stmt: { sql: 'SELECT 1 AS ok' } },
            { type: 'close' },
          ],
        }),
      });
      const latencyMs = Math.max(1, Date.now() - startedAt);
      const payload = await res.json().catch(() => null) as any;
      const firstResult = payload?.results?.[0];
      if (res.ok && firstResult?.type === 'ok') {
        return {
          configured: true,
          enabled: true,
          ok: true,
          provider: 'turso',
          httpStatus: res.status,
          latencyMs,
          message: `Turso libSQL Hrana SELECT 1 执行成功 (${latencyMs}ms)`,
          checkedAt,
        };
      }
      return {
        configured: true,
        enabled: true,
        ok: false,
        provider: 'turso',
        httpStatus: res.status,
        latencyMs,
        message: firstResult?.error?.message
          ? `Turso SQL 错误：${String(firstResult.error.message).slice(0, 120)}`
          : `Turso 探测失败 (HTTP ${res.status})`,
        checkedAt,
      };
    }

    if (db.provider === 'neon') {
      let connUri = db.connectionString || '';
      let host = db.host || '';
      if (connUri) {
        try {
          const parsed = new URL(connUri.replace(/^postgresql?:\/\//i, 'https://'));
          host = parsed.hostname;
        } catch {}
      } else if (db.host && db.databaseName && db.username && db.password) {
        connUri = `postgres://${encodeURIComponent(db.username)}:${encodeURIComponent(db.password)}@${db.host}/${encodeURIComponent(db.databaseName)}?sslmode=require`;
      }
      if (!host || isBlockedPrivateHost(host) || !connUri) {
        return { configured: false, enabled: true, ok: false, provider: 'neon', message: '请填写有效的 Neon Postgres 连接串或连接参数', checkedAt };
      }
      const sqlEndpoint = `https://${host}/sql`;
      const res = await fetchWithTimeout(sqlEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Neon-Connection-String': connUri,
        },
        body: JSON.stringify({ query: 'SELECT 1 AS ok', params: [] }),
      });
      const latencyMs = Math.max(1, Date.now() - startedAt);
      if (res.ok) {
        return {
          configured: true,
          enabled: true,
          ok: true,
          provider: 'neon',
          httpStatus: res.status,
          latencyMs,
          message: `Neon HTTP SQL SELECT 1 执行成功 (${latencyMs}ms)`,
          checkedAt,
        };
      }
      const detail = (await res.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 120);
      return {
        configured: true,
        enabled: true,
        ok: false,
        provider: 'neon',
        httpStatus: res.status,
        latencyMs,
        message: `Neon 探测失败 (HTTP ${res.status})：${detail || '请检查连接串与密码'}`,
        checkedAt,
      };
    }

    if (db.provider === 'planetscale') {
      let host = db.host || '';
      let username = db.username || '';
      let password = db.password || '';
      if (db.connectionString && (!host || !username || !password)) {
        try {
          const parsed = new URL(db.connectionString.replace(/^mysql:\/\//i, 'https://'));
          host = host || parsed.hostname;
          username = username || decodeURIComponent(parsed.username);
          password = password || decodeURIComponent(parsed.password);
        } catch {}
      }
      if (!host || isBlockedPrivateHost(host) || !username || !password) {
        return { configured: false, enabled: true, ok: false, provider: 'planetscale', message: '请填写 PlanetScale Host、Username 与 Password', checkedAt };
      }
      const basic = btoa(`${username}:${password}`);
      const res = await fetchWithTimeout(`https://${host}/psdb.v1alpha1.Database/CreateSession`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basic}`,
          'Content-Type': 'application/json',
        },
        body: '{}',
      });
      const latencyMs = Math.max(1, Date.now() - startedAt);
      if (res.ok) {
        return {
          configured: true,
          enabled: true,
          ok: true,
          provider: 'planetscale',
          httpStatus: res.status,
          latencyMs,
          message: `PlanetScale Serverless 会话创建成功 (${latencyMs}ms)`,
          checkedAt,
        };
      }
      return {
        configured: true,
        enabled: true,
        ok: false,
        provider: 'planetscale',
        httpStatus: res.status,
        latencyMs,
        message: res.status === 401 || res.status === 403
          ? `PlanetScale 凭据无效 (HTTP ${res.status})`
          : `PlanetScale 探测失败 (HTTP ${res.status})`,
        checkedAt,
      };
    }

    if (db.provider === 'tidb_serverless') {
      const safeUrl = parseSafeExternalHttpsUrl(db.endpoint || '');
      if (!safeUrl || !db.username || !db.password) {
        return { configured: false, enabled: true, ok: false, provider: 'tidb_serverless', message: '请填写 TiDB Serverless HTTP Endpoint、Public Key 与 Private Key', checkedAt };
      }
      const basic = btoa(`${db.username}:${db.password}`);
      const endpointStr = safeUrl.toString().replace(/\/$/, '');
      const isSqlApi = /\/sql$/i.test(endpointStr);
      const res = await fetchWithTimeout(endpointStr, {
        method: isSqlApi ? 'POST' : 'GET',
        headers: {
          Authorization: `Basic ${basic}`,
          ...(isSqlApi ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(isSqlApi ? { body: JSON.stringify({ query: 'SELECT 1 AS ok' }) } : {}),
      });
      const latencyMs = Math.max(1, Date.now() - startedAt);
      if (res.ok) {
        return {
          configured: true,
          enabled: true,
          ok: true,
          provider: 'tidb_serverless',
          httpStatus: res.status,
          latencyMs,
          message: `TiDB Serverless HTTP API 鉴权连通成功 (HTTP ${res.status} · ${latencyMs}ms)`,
          checkedAt,
        };
      }
      return {
        configured: true,
        enabled: true,
        ok: false,
        provider: 'tidb_serverless',
        httpStatus: res.status,
        latencyMs,
        message: res.status === 401 || res.status === 403
          ? `TiDB Serverless 密钥鉴权失败 (HTTP ${res.status})`
          : `TiDB Serverless 探测失败 (HTTP ${res.status})`,
        checkedAt,
      };
    }

    return { configured: false, enabled: true, ok: false, provider: db.provider, message: '不支持的数据库类型', checkedAt };
  } catch (error: any) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const msg = error?.name === 'AbortError' ? '数据库探测超时 (>7s)，请检查域名与网络' : String(error?.message || error || '连接失败').slice(0, 140);
    return {
      configured: true,
      enabled: true,
      ok: false,
      provider: db.provider,
      latencyMs,
      message: msg,
      checkedAt,
    };
  }
}

export async function probeExternalBucket(bucket: StoredExternalBucketConfig): Promise<ConnectorProbeState> {
  const checkedAt = Date.now();
  if (!bucket || !bucket.enabled) {
    return {
      configured: false,
      enabled: false,
      ok: false,
      provider: bucket?.provider || null,
      message: '外站存储桶尚未启用',
      checkedAt,
    };
  }
  const storeConfig = connectorToObjectStoreConfig(bucket);
  if (!storeConfig) {
    return {
      configured: false,
      enabled: true,
      ok: false,
      provider: bucket.provider,
      message: '外站存储桶配置不完整（请检查 Endpoint / Bucket / Region / AccessKey / SecretKey）',
      checkedAt,
    };
  }
  const result = await probeExternalObjectStoreDetailed(storeConfig);
  return {
    configured: true,
    enabled: true,
    ok: result.ok,
    provider: bucket.provider,
    latencyMs: result.latencyMs,
    httpStatus: result.httpStatus,
    message: result.message,
    checkedAt,
  };
}
