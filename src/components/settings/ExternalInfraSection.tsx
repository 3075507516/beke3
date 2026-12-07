import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Cloud,
  Database,
  HardDrive,
  HelpCircle,
  Info,
  KeyRound,
  RotateCw,
  Save,
  ShieldCheck,
  Trash2,
  Zap,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getAdminSessionToken } from '../../utils/adminSession';
import type {
  ExternalBucketProviderType,
  ExternalConnectorProbeState,
  ExternalDbProviderType,
} from '../../types';

interface ExternalInfraSectionProps {
  open: boolean;
  onToggle: () => void;
}

interface DbGuideMeta {
  id: ExternalDbProviderType;
  name: string;
  freeTier: string;
  protocol: string;
  summary: string;
  steps: string[];
  note: string;
}

const DB_PROVIDER_GUIDES: DbGuideMeta[] = [
  {
    id: 'supabase',
    name: 'Supabase',
    freeTier: '免费 500MB PostgreSQL + 5GB 流量',
    protocol: 'HTTPS PostgREST API',
    summary: '基于托管 PostgreSQL，内置 REST API 与认证体系，边缘函数可直接通过 HTTPS 零冷启动访问。',
    steps: [
      '登录 Supabase 控制台 → 新建或进入项目 → 左侧 Settings → API。',
      '复制 Project URL（形如 https://abcdefghijk.supabase.co）填入上方项目地址。',
      '复制 anon public 或 service_role 密钥填入 API Key（建议测试用 anon，服务端管理用 service_role）。',
    ],
    note: '免费版连续 7 天无请求会休眠，点一次状态灯或保存检测即可唤醒；表权限受 RLS 策略控制。',
  },
  {
    id: 'neon',
    name: 'Neon',
    freeTier: '免费 0.5GB 存储 + 自动缩容',
    protocol: 'Neon Serverless HTTP SQL (/sql)',
    summary: '无服务器 PostgreSQL，支持分支（Branching）与官方 HTTP SQL 接口，完美兼容 Cloudflare Workers 与边缘节点。',
    steps: [
      '登录 Neon Console → 创建项目后在 Dashboard 的 Connection Details 复制完整 Connection String。',
      '格式类似：postgres://用户名:密码@ep-xxxx.us-east-2.aws.neon.tech/neondb?sslmode=require。',
      '直接粘贴整段连接串，或分别填写 Host / 数据库名 / 用户名 / 密码即可点击一键保存。',
    ],
    note: '本系统通过 Neon 官方 https://<host>/sql 接口直连执行 SELECT 1 真实检测，无需额外 TCP 代理。',
  },
  {
    id: 'turso',
    name: 'Turso',
    freeTier: '免费 9GB 存储 + 500 个边缘库',
    protocol: 'libSQL Hrana v2 HTTP Pipeline',
    summary: '基于 SQLite 分支 libSQL 的全球边缘数据库，与 Cloudflare D1 语法几乎 100% 一致，延迟极低。',
    steps: [
      '登录 Turso Dashboard（或 CLI 运行 turso db show <库名>）获取数据库 URL（libsql://xxx.turso.io）。',
      '在控制台点击 Create Token（或运行 turso db tokens create <库名>）生成 Auth Token。',
      '分别填入 Database URL 与 Auth Token 后一键保存，即可完成 SELECT 1 真实连通探测。',
    ],
    note: 'libsql:// 地址会自动安全转换为 HTTPS /v2/pipeline 接口进行读写验证，支持亿级免费行读。',
  },
  {
    id: 'tidb_serverless',
    name: 'TiDB Serverless',
    freeTier: '免费 5GB 存储 + 5000 万 RU/月',
    protocol: 'TiDB Cloud Data Service / HTTP SQL',
    summary: 'PingCAP 推出的 Serverless 分布式 MySQL 兼容数据库，免费容量高达 5GB，支持 HTAP 与 HTTPS Data API。',
    steps: [
      '登录 TiDB Cloud → 创建 Serverless Cluster → 左侧进入 Data Service（或 Chat2Query / HTTP SQL）。',
      '创建一个 HTTPS Endpoint（例如 https://eu-central-1.data.tidbcloud.com/api/v1beta/app/.../endpoint 或 /v1beta/sql）。',
      '在 API Keys 中创建一对 Public Key（填用户名）与 Private Key（填密码），粘贴后一键保存测试。',
    ],
    note: '注意需使用 TiDB Cloud 提供的 HTTPS Endpoint（非纯 4000 TCP 端口），以保证边缘环境直连互通。',
  },
  {
    id: 'planetscale',
    name: 'PlanetScale',
    freeTier: 'Vitess MySQL 架构 · HTTP Fetch API',
    protocol: 'PlanetScale Vitess HTTPS Session API',
    summary: '基于 Vitess 的高性能 MySQL Serverless 平台，提供无锁表结构变更与官方 Serverless HTTP 驱动通道。',
    steps: [
      '登录 PlanetScale 控制台 → 进入数据库 → 点击 Connect → Connect with: @planetscale/database。',
      '生成一组连接密码，记录 Host（如 aws.connect.psdb.cloud）、Username 与 Password（或完整 mysql:// 串）。',
      '填入表单后点击一键保存，系统将通过 CreateSession HTTP API 进行真实鉴权握手。',
    ],
    note: '若使用传统 Hobby/Scaler 计划，请确保连接凭据尚未过期且角色具备读写权限。',
  },
  {
    id: 'cloudflare_d1',
    name: 'Cloudflare D1',
    freeTier: '免费 5GB + 每日 500 万次行读',
    protocol: '原生 Pages Binding DB / D1 REST API',
    summary: 'Cloudflare 原生边缘 SQLite 数据库，与本站零延迟集成；既支持控制台绑定 DB，也支持跨账号 D1 REST API。',
    steps: [
      '方式一（推荐本站点原生绑定）：前往 Cloudflare Pages → Settings → Bindings 添加 D1 变量名 DB，以下表单全部留空即可实时检测。',
      '方式二（接入其它账号的 D1）：从 Cloudflare Dashboard 复制 Account ID、D1 Database ID 与带 D1 Edit 权限的 API Token。',
      '保存后系统会实时执行 SELECT 1 查询，绿灯亮起即表示 D1 数据库已可正常读写。',
    ],
    note: '原生绑定 DB 性能最强且无额外 API 次数开销；REST API 模式适合跨站点或独立 VPS 远程接入 D1。',
  },
];

interface BucketPresetMeta {
  id: ExternalBucketProviderType;
  name: string;
  freeTier: string;
  endpointHint: string;
  defaultRegion: string;
  guide: string;
}

const BUCKET_PRESETS: BucketPresetMeta[] = [
  {
    id: 'r2_s3',
    name: 'Cloudflare R2 (S3 API)',
    freeTier: '10GB/月免费 · 0 出站流量费',
    endpointHint: 'https://<你的ACCOUNT_ID>.r2.cloudflarestorage.com',
    defaultRegion: 'auto',
    guide: 'R2 控制台 → Manage R2 API Tokens 创建 Object Read & Write 令牌；Endpoint 填 S3 API 根地址（不要带桶名）。',
  },
  {
    id: 'backblaze_b2',
    name: 'Backblaze B2',
    freeTier: '10GB 永久免费存储 + 每日 1GB 下载',
    endpointHint: 'https://s3.us-west-004.backblazeb2.com',
    defaultRegion: 'us-west-004',
    guide: 'B2 控制台 → Buckets 查看 Endpoint 与 Region（如 us-west-004）；App Keys 创建读写密钥填入即可。',
  },
  {
    id: 'supabase_s3',
    name: 'Supabase Storage (S3)',
    freeTier: '免费 1GB 存储 + 5GB 流量',
    endpointHint: 'https://<PROJECT_REF>.storage.supabase.co/storage/v1/s3',
    defaultRegion: 'ap-southeast-1',
    guide: 'Supabase → Project Settings → Storage → S3 Access Keys 生成 Access Key ID 与 Secret，Endpoint 末尾保持 /storage/v1/s3。',
  },
  {
    id: 's3',
    name: '通用 S3 (Tigris / 七牛 / MinIO)',
    freeTier: 'Tigris 5GB 免费 / 自建无上限',
    endpointHint: 'https://fly.storage.tigris.dev',
    defaultRegion: 'auto',
    guide: '支持任意兼容 AWS S3 Path-Style 的免费对象存储（Tigris、Cloudflare R2、MinIO、Garage、七牛 S3 域名等）。',
  },
  {
    id: 'cos',
    name: '腾讯云 COS',
    freeTier: '新客 50GB 试用包',
    endpointHint: '',
    defaultRegion: 'ap-guangzhou',
    guide: 'Bucket 名称需带 APPID 后缀（如 mybucket-1250000000），Region 填如 ap-guangzhou / ap-shanghai。',
  },
  {
    id: 'oss',
    name: '阿里云 OSS',
    freeTier: 'OSS V4 签名兼容',
    endpointHint: '',
    defaultRegion: 'cn-hangzhou',
    guide: '填写 Bucket 名与地域（如 cn-hangzhou / cn-beijing），使用 RAM 子账号 AccessKey ID 与 Secret。',
  },
];

function StatusLightPill({
  label,
  subLabel,
  state,
}: {
  label: string;
  subLabel?: string;
  state: 'ok' | 'error' | 'idle';
}) {
  if (state === 'ok') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800">
        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.75)]" />
        <span>{label}{subLabel ? ` · ${subLabel}` : ''}</span>
      </span>
    );
  }
  if (state === 'error') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800">
        <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.6)]" />
        <span>{label}{subLabel ? ` · ${subLabel}` : ''}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-500 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700">
      <span className="w-2 h-2 rounded-full bg-slate-400" />
      <span>{label}</span>
    </span>
  );
}

export const ExternalInfraSection: React.FC<ExternalInfraSectionProps> = ({ open, onToggle }) => {
  const {
    currentUser,
    systemSettings,
    cloudServicesStatus,
    refreshChannelStatus,
    showToast,
  } = useApp();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [probing, setProbing] = useState(false);
  const [showGuides, setShowGuides] = useState(true);
  const [activeGuideTab, setActiveGuideTab] = useState<ExternalDbProviderType>('supabase');

  // Native binding snapshot
  const [nativeStatus, setNativeStatus] = useState<{ d1: boolean; r2: boolean; kv: boolean; envObjectStorageProvider: string | null }>({
    d1: cloudServicesStatus.d1,
    r2: cloudServicesStatus.r2,
    kv: cloudServicesStatus.kv,
    envObjectStorageProvider: cloudServicesStatus.objectStorageProvider,
  });

  // Live probe states (returned by server)
  const [dbProbe, setDbProbe] = useState<ExternalConnectorProbeState | null>(cloudServicesStatus.externalDb || null);
  const [bucketProbe, setBucketProbe] = useState<ExternalConnectorProbeState | null>(cloudServicesStatus.externalBucket || null);

  // Saved masked hints (never raw secrets!)
  const [secretMasks, setSecretMasks] = useState<{
    connectionStringMask: string;
    apiKeyMask: string;
    authTokenMask: string;
    passwordMask: string;
    secretAccessKeyMask: string;
  }>({
    connectionStringMask: '',
    apiKeyMask: '',
    authTokenMask: '',
    passwordMask: '',
    secretAccessKeyMask: '',
  });

  // Form state — Database
  const [dbForm, setDbForm] = useState<{
    enabled: boolean;
    provider: ExternalDbProviderType;
    label: string;
    projectUrl: string;
    databaseUrl: string;
    connectionString: string;
    host: string;
    port: string;
    databaseName: string;
    accountId: string;
    endpoint: string;
    username: string;
    apiKey: string;
    authToken: string;
    password: string;
  }>({
    enabled: false,
    provider: 'supabase',
    label: '',
    projectUrl: '',
    databaseUrl: '',
    connectionString: '',
    host: '',
    port: '',
    databaseName: '',
    accountId: '',
    endpoint: '',
    username: '',
    apiKey: '',
    authToken: '',
    password: '',
  });

  // Form state — Bucket
  const [bucketForm, setBucketForm] = useState<{
    enabled: boolean;
    preferExternal: boolean;
    provider: ExternalBucketProviderType;
    label: string;
    endpoint: string;
    bucket: string;
    region: string;
    publicBaseUrl: string;
    accessKeyId: string;
    secretAccessKey: string;
  }>({
    enabled: false,
    preferExternal: false,
    provider: 'r2_s3',
    label: '',
    endpoint: '',
    bucket: '',
    region: 'auto',
    publicBaseUrl: '',
    accessKeyId: '',
    secretAccessKey: '',
  });

  const applyServerSnapshot = useCallback((data: any) => {
    const c = data?.connectors;
    if (!c) return;
    if (c.db) {
      setDbForm(prev => ({
        ...prev,
        enabled: Boolean(c.db.enabled),
        provider: (c.db.provider || 'supabase') as ExternalDbProviderType,
        label: String(c.db.label || ''),
        projectUrl: String(c.db.projectUrl || ''),
        databaseUrl: String(c.db.databaseUrl || ''),
        host: String(c.db.host || ''),
        port: String(c.db.port || ''),
        databaseName: String(c.db.databaseName || ''),
        accountId: String(c.db.accountId || ''),
        endpoint: String(c.db.endpoint || ''),
        username: String(c.db.username || ''),
        // Keep secret inputs blank after save/load; server shows masked hints instead
        connectionString: '',
        apiKey: '',
        authToken: '',
        password: '',
      }));
      if (c.db.provider) setActiveGuideTab(c.db.provider as ExternalDbProviderType);
    }
    if (c.bucket) {
      setBucketForm(prev => ({
        ...prev,
        enabled: Boolean(c.bucket.enabled),
        preferExternal: Boolean(c.bucket.preferExternal),
        provider: (c.bucket.provider || 'r2_s3') as ExternalBucketProviderType,
        label: String(c.bucket.label || ''),
        endpoint: String(c.bucket.endpoint || ''),
        bucket: String(c.bucket.bucket || ''),
        region: String(c.bucket.region || 'auto'),
        publicBaseUrl: String(c.bucket.publicBaseUrl || ''),
        accessKeyId: String(c.bucket.accessKeyId || ''),
        secretAccessKey: '',
      }));
    }
    setSecretMasks({
      connectionStringMask: String(c.db?.connectionStringMask || ''),
      apiKeyMask: String(c.db?.apiKeyMask || ''),
      authTokenMask: String(c.db?.authTokenMask || ''),
      passwordMask: String(c.db?.passwordMask || ''),
      secretAccessKeyMask: String(c.bucket?.secretAccessKeyMask || ''),
    });
    if (data?.probe?.db || c.lastStatus?.db) {
      setDbProbe(data?.probe?.db || c.lastStatus?.db || null);
    } else {
      setDbProbe(null);
    }
    if (data?.probe?.bucket || c.lastStatus?.bucket) {
      setBucketProbe(data?.probe?.bucket || c.lastStatus?.bucket || null);
    } else {
      setBucketProbe(null);
    }
    if (data?.nativeStatus) {
      setNativeStatus(data.nativeStatus);
    }
  }, []);

  const loadConnectors = useCallback(async (withLiveProbe = false) => {
    const token = getAdminSessionToken();
    if (!token || currentUser?.role !== 'admin') return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/external-connectors${withLiveProbe ? '?probe=1' : ''}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        cache: 'no-store',
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        applyServerSnapshot(data);
      }
    } catch {
      // Ignore transient load failures
    } finally {
      setLoading(false);
    }
  }, [currentUser?.role, applyServerSnapshot]);

  useEffect(() => {
    if (currentUser?.role === 'admin') {
      void loadConnectors(false);
    }
  }, [currentUser?.id, currentUser?.role, loadConnectors]);

  const handleSaveAndProbe = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = getAdminSessionToken();
    if (!token) {
      showToast('请先以管理员身份登录再保存外站连接配置', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/admin/external-connectors', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          db: dbForm,
          bucket: bucketForm,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || `保存失败 (HTTP ${res.status})`);
      }
      applyServerSnapshot(data);
      await refreshChannelStatus({ probeExternal: false });

      const dbOk = data?.probe?.db?.ok;
      const bucketOk = data?.probe?.bucket?.ok;
      const messages: string[] = [];
      if (dbForm.enabled) {
        messages.push(dbOk ? `数据库(${dbForm.provider})已点亮绿灯` : `数据库未通过：${data?.probe?.db?.message || '请核对凭据'}`);
      }
      if (bucketForm.enabled) {
        messages.push(bucketOk ? `存储桶(${bucketForm.provider})已点亮绿灯` : `存储桶未通过：${data?.probe?.bucket?.message || '请核对密钥'}`);
      }
      if (messages.length === 0) {
        showToast('配置已加密保存至云端数据库', 'success');
      } else {
        const allGood = (!dbForm.enabled || dbOk) && (!bucketForm.enabled || bucketOk);
        showToast(`已保存！${messages.join('；')}`, allGood ? 'success' : 'info');
      }
    } catch (err: any) {
      showToast(err?.message || '保存外站接入配置失败', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleManualProbe = async (target: 'all' | 'db' | 'bucket' = 'all') => {
    const token = getAdminSessionToken();
    if (!token) {
      showToast('需要管理员会话才能触发实时连通检测', 'error');
      return;
    }
    setProbing(true);
    try {
      const res = await fetch('/api/admin/external-connectors/probe', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ target }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || '实时探测失败');
      }
      applyServerSnapshot(data);
      await refreshChannelStatus({ probeExternal: false });
      showToast('已完成外站数据库与存储桶实时连通探测', 'success');
    } catch (err: any) {
      showToast(err?.message || '实时探测失败', 'error');
    } finally {
      setProbing(false);
    }
  };

  const handleResetConnectors = async (target: 'db' | 'bucket' | 'all') => {
    const token = getAdminSessionToken();
    if (!token) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/external-connectors?target=${target}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) throw new Error(data?.error || '重置失败');
      applyServerSnapshot(data);
      await refreshChannelStatus({ probeExternal: false });
      showToast('已清除对应外站接入配置与已保存密钥', 'info');
    } catch (err: any) {
      showToast(err?.message || '重置失败', 'error');
    } finally {
      setSaving(false);
    }
  };

  const selectDbProvider = (provider: ExternalDbProviderType) => {
    setDbForm(prev => ({ ...prev, provider }));
    setActiveGuideTab(provider);
  };

  const selectBucketPreset = (preset: BucketPresetMeta) => {
    setBucketForm(prev => ({
      ...prev,
      provider: preset.id,
      region: prev.provider === preset.id && prev.region ? prev.region : preset.defaultRegion,
    }));
  };

  const dbLightState: 'ok' | 'error' | 'idle' = dbProbe?.enabled
    ? dbProbe.ok ? 'ok' : 'error'
    : 'idle';
  const bucketLightState: 'ok' | 'error' | 'idle' = bucketProbe?.enabled
    ? bucketProbe.ok ? 'ok' : 'error'
    : 'idle';

  const activeDbGuide = DB_PROVIDER_GUIDES.find(g => g.id === activeGuideTab) || DB_PROVIDER_GUIDES[0];
  const activeBucketPreset = BUCKET_PRESETS.find(p => p.id === bucketForm.provider) || BUCKET_PRESETS[0];
  const isLoggedInAdmin = Boolean(currentUser?.role === 'admin' && getAdminSessionToken());

  return (
    <div
      className={`rounded-3xl border shadow-sm overflow-hidden transition-all duration-300 ${
        systemSettings.transparentCards
          ? 'bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border-white/20'
          : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
      }`}
    >
      {/* Collapsible Header Bar */}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onClick={onToggle}
        onKeyDown={event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onToggle();
          }
        }}
        className="p-5 flex flex-wrap items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/60 dark:hover:bg-slate-800/50 transition border-b border-slate-100 dark:border-slate-800"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Database className="w-5 h-5 text-emerald-500 shrink-0" />
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              外站免费数据库与存储桶一键接入中心 (可打开 / 收拢)
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              登录后填写表单一键加密保存：支持 Supabase / Neon / PlanetScale / TiDB Serverless / Turso / D1 与免费 S3 存储桶及真实状态灯
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusLightPill
            label={dbProbe?.enabled ? `数据库:${dbProbe.provider}` : '外站数据库:未启用'}
            subLabel={dbProbe?.enabled && dbProbe.ok && dbProbe.latencyMs ? `${dbProbe.latencyMs}ms` : undefined}
            state={dbLightState}
          />
          <StatusLightPill
            label={bucketProbe?.enabled ? `存储桶:${bucketProbe.provider}` : '外站存储桶:未启用'}
            subLabel={bucketProbe?.enabled && bucketProbe.ok && bucketProbe.latencyMs ? `${bucketProbe.latencyMs}ms` : undefined}
            state={bucketLightState}
          />
          {open ? (
            <ChevronUp className="w-5 h-5 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />
          )}
        </div>
      </div>

      {open && (
        <div className="p-5 sm:p-6 space-y-6">
          {!isLoggedInAdmin ? (
            <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50/70 dark:border-amber-900/60 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>请先通过管理员账号登录获取有效服务端会话后，再保存或检测外站数据库与存储桶连接凭据。</span>
            </div>
          ) : (
            <>
              {/* 1. Real Live Status Lights Panel */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-emerald-500" />
                    <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      真实接入状态灯（服务端实际发送 SELECT 1 / API 握手 / S3 Bucket List 实时探测）
                    </h4>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={probing || loading}
                      onClick={() => void handleManualProbe('all')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition disabled:opacity-50"
                    >
                      <RotateCw className={`w-3.5 h-3.5 ${probing ? 'animate-spin' : ''}`} />
                      <span>{probing ? '正在实时探测…' : '立即实时检测全部状态灯'}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                  {/* Light 1: External Database */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-100">外站数据库状态灯</span>
                      <StatusLightPill
                        label={dbLightState === 'ok' ? '已连通' : dbLightState === 'error' ? '探测失败' : '未启用'}
                        subLabel={dbProbe?.latencyMs ? `${dbProbe.latencyMs}ms` : undefined}
                        state={dbLightState}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 break-words leading-snug">
                      {dbProbe?.message || '请填写左侧数据库信息并点击一键保存检测'}
                    </p>
                    {dbProbe?.checkedAt && (
                      <p className="text-[10px] text-slate-400 font-mono">
                        检测时间：{new Date(dbProbe.checkedAt).toLocaleTimeString()}
                      </p>
                    )}
                  </div>

                  {/* Light 2: External Object Bucket */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-100">外站存储桶状态灯</span>
                      <StatusLightPill
                        label={bucketLightState === 'ok' ? '已连通' : bucketLightState === 'error' ? '探测失败' : '未启用'}
                        subLabel={bucketProbe?.latencyMs ? `${bucketProbe.latencyMs}ms` : undefined}
                        state={bucketLightState}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 break-words leading-snug">
                      {bucketProbe?.message || '请填写右侧免费存储桶信息并点击一键保存检测'}
                    </p>
                    {bucketProbe?.checkedAt && (
                      <p className="text-[10px] text-slate-400 font-mono">
                        检测时间：{new Date(bucketProbe.checkedAt).toLocaleTimeString()}
                      </p>
                    )}
                  </div>

                  {/* Light 3: Native Cloudflare D1 */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-100">站点主库 Cloudflare D1</span>
                      <StatusLightPill
                        label={nativeStatus.d1 || cloudServicesStatus.d1 ? '已连接' : '未绑定'}
                        state={nativeStatus.d1 || cloudServicesStatus.d1 ? 'ok' : 'error'}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      用于加密保存本面板凭据、博客站点主数据与登录账户
                    </p>
                  </div>

                  {/* Light 4: Native Cloudflare R2 */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-100">站点主桶 Cloudflare R2</span>
                      <StatusLightPill
                        label={nativeStatus.r2 || cloudServicesStatus.r2 ? '已连接' : '未绑定'}
                        state={nativeStatus.r2 || cloudServicesStatus.r2 ? 'ok' : 'idle'}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      未绑定 R2 或开启“优先外站桶”时，自动使用已接入的外站免费桶
                    </p>
                  </div>
                </div>
              </div>

              {/* 2. Form: Left (External Database) + Right (Free Storage Bucket) */}
              <form onSubmit={handleSaveAndProbe} className="space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {/* LEFT CARD: EXTERNAL DATABASE */}
                  <div className="p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 dark:border-slate-700 pb-3">
                      <div className="flex items-center gap-2">
                        <Database className="w-4 h-4 text-sky-500" />
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          一、外站免费数据库接入配置
                        </span>
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={dbForm.enabled}
                          onChange={e => setDbForm(prev => ({ ...prev, enabled: e.target.checked }))}
                          className="w-4 h-4 rounded text-sky-500"
                        />
                        <span>启用此数据库接入</span>
                      </label>
                    </div>

                    {/* 6 DB Provider Tabs */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {DB_PROVIDER_GUIDES.map(item => {
                        const active = dbForm.provider === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => selectDbProvider(item.id)}
                            className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                              active
                                ? 'border-sky-500 ring-2 ring-sky-500/25 bg-white dark:bg-slate-900'
                                : 'border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/50 hover:border-sky-300'
                            }`}
                          >
                            <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{item.name}</div>
                            <div className="text-[10px] text-emerald-600 dark:text-emerald-400 truncate mt-0.5">{item.freeTier}</div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Provider-specific Fields */}
                    <div className="space-y-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          备注名称（可选）
                        </label>
                        <input
                          type="text"
                          value={dbForm.label}
                          onChange={e => setDbForm(prev => ({ ...prev, label: e.target.value }))}
                          placeholder={`例如：我的免费 ${activeDbGuide.name}`}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        />
                      </div>

                      {dbForm.provider === 'supabase' && (
                        <>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              Supabase Project URL *
                            </label>
                            <input
                              type="url"
                              value={dbForm.projectUrl}
                              onChange={e => setDbForm(prev => ({ ...prev, projectUrl: e.target.value }))}
                              placeholder="https://your-project-ref.supabase.co"
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              Supabase API Key (anon 或 service_role) *
                            </label>
                            <input
                              type="password"
                              autoComplete="new-password"
                              value={dbForm.apiKey}
                              onChange={e => setDbForm(prev => ({ ...prev, apiKey: e.target.value }))}
                              placeholder={secretMasks.apiKeyMask ? `已加密保存 (${secretMasks.apiKeyMask})，留空保持不变` : 'eyJhbGciOiJIUzI1NiIs...'}
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                            />
                          </div>
                        </>
                      )}

                      {dbForm.provider === 'neon' && (
                        <>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              Neon Connection String（推荐直接粘贴整段 URI）
                            </label>
                            <input
                              type="password"
                              autoComplete="new-password"
                              value={dbForm.connectionString}
                              onChange={e => setDbForm(prev => ({ ...prev, connectionString: e.target.value }))}
                              placeholder={secretMasks.connectionStringMask ? `已保存 (${secretMasks.connectionStringMask})，留空保持不变` : 'postgres://neondb_owner:xxx@ep-xxx.aws.neon.tech/neondb?sslmode=require'}
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                或填写 Host
                              </label>
                              <input
                                type="text"
                                value={dbForm.host}
                                onChange={e => setDbForm(prev => ({ ...prev, host: e.target.value }))}
                                placeholder="ep-xxx.aws.neon.tech"
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                数据库名 (Database)
                              </label>
                              <input
                                type="text"
                                value={dbForm.databaseName}
                                onChange={e => setDbForm(prev => ({ ...prev, databaseName: e.target.value }))}
                                placeholder="neondb"
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                用户名 (Role)
                              </label>
                              <input
                                type="text"
                                value={dbForm.username}
                                onChange={e => setDbForm(prev => ({ ...prev, username: e.target.value }))}
                                placeholder="neondb_owner"
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                密码 (Password)
                              </label>
                              <input
                                type="password"
                                autoComplete="new-password"
                                value={dbForm.password}
                                onChange={e => setDbForm(prev => ({ ...prev, password: e.target.value }))}
                                placeholder={secretMasks.passwordMask ? `已保存 (${secretMasks.passwordMask})` : '填写数据库密码'}
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                              />
                            </div>
                          </div>
                        </>
                      )}

                      {dbForm.provider === 'turso' && (
                        <>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              Turso Database URL (libsql:// 或 https://) *
                            </label>
                            <input
                              type="text"
                              value={dbForm.databaseUrl}
                              onChange={e => setDbForm(prev => ({ ...prev, databaseUrl: e.target.value }))}
                              placeholder="libsql://your-db-yourname.turso.io"
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              Turso Auth Token *
                            </label>
                            <input
                              type="password"
                              autoComplete="new-password"
                              value={dbForm.authToken}
                              onChange={e => setDbForm(prev => ({ ...prev, authToken: e.target.value }))}
                              placeholder={secretMasks.authTokenMask ? `已加密保存 (${secretMasks.authTokenMask})，留空保持不变` : 'eyJhbGciOiJFZERTQSIs...'}
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                            />
                          </div>
                        </>
                      )}

                      {dbForm.provider === 'planetscale' && (
                        <>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              Host 地址 *
                            </label>
                            <input
                              type="text"
                              value={dbForm.host}
                              onChange={e => setDbForm(prev => ({ ...prev, host: e.target.value }))}
                              placeholder="aws.connect.psdb.cloud"
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                Username *
                              </label>
                              <input
                                type="text"
                                value={dbForm.username}
                                onChange={e => setDbForm(prev => ({ ...prev, username: e.target.value }))}
                                placeholder="PlanetScale Username"
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                Password *
                              </label>
                              <input
                                type="password"
                                autoComplete="new-password"
                                value={dbForm.password}
                                onChange={e => setDbForm(prev => ({ ...prev, password: e.target.value }))}
                                placeholder={secretMasks.passwordMask ? `已保存 (${secretMasks.passwordMask})` : 'pscale_pw_...'}
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              或粘贴 mysql:// 连接串（可选）
                            </label>
                            <input
                              type="password"
                              autoComplete="new-password"
                              value={dbForm.connectionString}
                              onChange={e => setDbForm(prev => ({ ...prev, connectionString: e.target.value }))}
                              placeholder={secretMasks.connectionStringMask ? `已保存 (${secretMasks.connectionStringMask})` : 'mysql://user:pscale_pw_xxx@aws.connect.psdb.cloud/dbname?ssl={"rejectUnauthorized":true}'}
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                            />
                          </div>
                        </>
                      )}

                      {dbForm.provider === 'tidb_serverless' && (
                        <>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              TiDB Cloud HTTPS Endpoint *
                            </label>
                            <input
                              type="url"
                              value={dbForm.endpoint}
                              onChange={e => setDbForm(prev => ({ ...prev, endpoint: e.target.value }))}
                              placeholder="https://region.data.tidbcloud.com/api/v1beta/app/.../endpoint"
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                Public Key (用户名) *
                              </label>
                              <input
                                type="text"
                                value={dbForm.username}
                                onChange={e => setDbForm(prev => ({ ...prev, username: e.target.value }))}
                                placeholder="TiDB Public Key"
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                Private Key (密码) *
                              </label>
                              <input
                                type="password"
                                autoComplete="new-password"
                                value={dbForm.password}
                                onChange={e => setDbForm(prev => ({ ...prev, password: e.target.value }))}
                                placeholder={secretMasks.passwordMask ? `已保存 (${secretMasks.passwordMask})` : 'TiDB Private Key'}
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                              />
                            </div>
                          </div>
                        </>
                      )}

                      {dbForm.provider === 'cloudflare_d1' && (
                        <>
                          <p className="text-[11px] text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40 border border-sky-200/70 dark:border-sky-900 rounded-xl p-2.5">
                            提示：若要检测本站已绑定的原生 Cloudflare D1 (变量名 DB)，下方三项全部留空并勾选启用即可；如需接入外部账号的 D1 REST API，请完整填写下方三项。
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                Cloudflare Account ID
                              </label>
                              <input
                                type="text"
                                value={dbForm.accountId}
                                onChange={e => setDbForm(prev => ({ ...prev, accountId: e.target.value }))}
                                placeholder="可选，跨账号 D1 REST 时填写"
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                D1 Database ID (UUID)
                              </label>
                              <input
                                type="text"
                                value={dbForm.databaseName}
                                onChange={e => setDbForm(prev => ({ ...prev, databaseName: e.target.value }))}
                                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              Cloudflare API Token (D1 Edit)
                            </label>
                            <input
                              type="password"
                              autoComplete="new-password"
                              value={dbForm.apiKey}
                              onChange={e => setDbForm(prev => ({ ...prev, apiKey: e.target.value }))}
                              placeholder={secretMasks.apiKeyMask ? `已保存 (${secretMasks.apiKeyMask})，留空保持不变` : '可选，跨账号 D1 REST 时填写'}
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                            />
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* RIGHT CARD: FREE OBJECT STORAGE BUCKET */}
                  <div className="p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 dark:border-slate-700 pb-3">
                      <div className="flex items-center gap-2">
                        <HardDrive className="w-4 h-4 text-emerald-500" />
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          二、免费对象存储桶接入配置（保存即参与文件读写）
                        </span>
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={bucketForm.enabled}
                          onChange={e => setBucketForm(prev => ({ ...prev, enabled: e.target.checked }))}
                          className="w-4 h-4 rounded text-emerald-500"
                        />
                        <span>启用此存储桶接入</span>
                      </label>
                    </div>

                    {/* Bucket Provider Presets */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {BUCKET_PRESETS.map(preset => {
                        const active = bucketForm.provider === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => selectBucketPreset(preset)}
                            className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                              active
                                ? 'border-emerald-500 ring-2 ring-emerald-500/25 bg-white dark:bg-slate-900'
                                : 'border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/50 hover:border-emerald-300'
                            }`}
                          >
                            <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{preset.name}</div>
                            <div className="text-[10px] text-emerald-600 dark:text-emerald-400 truncate mt-0.5">{preset.freeTier}</div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-3">
                      {(bucketForm.provider !== 'cos' && bucketForm.provider !== 'oss') && (
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            S3 Endpoint URL *
                          </label>
                          <input
                            type="url"
                            value={bucketForm.endpoint}
                            onChange={e => setBucketForm(prev => ({ ...prev, endpoint: e.target.value }))}
                            placeholder={activeBucketPreset.endpointHint}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                          />
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            Bucket 名称 *
                          </label>
                          <input
                            type="text"
                            value={bucketForm.bucket}
                            onChange={e => setBucketForm(prev => ({ ...prev, bucket: e.target.value }))}
                            placeholder={bucketForm.provider === 'cos' ? 'mybucket-1250000000' : 'fox3-media'}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            Region 区域 *
                          </label>
                          <input
                            type="text"
                            value={bucketForm.region}
                            onChange={e => setBucketForm(prev => ({ ...prev, region: e.target.value }))}
                            placeholder={activeBucketPreset.defaultRegion}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            Access Key ID *
                          </label>
                          <input
                            type="text"
                            value={bucketForm.accessKeyId}
                            onChange={e => setBucketForm(prev => ({ ...prev, accessKeyId: e.target.value }))}
                            placeholder="Access Key / SecretId"
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            Secret Access Key *
                          </label>
                          <input
                            type="password"
                            autoComplete="new-password"
                            value={bucketForm.secretAccessKey}
                            onChange={e => setBucketForm(prev => ({ ...prev, secretAccessKey: e.target.value }))}
                            placeholder={secretMasks.secretAccessKeyMask ? `已加密保存 (${secretMasks.secretAccessKeyMask})，留空不变` : 'Secret Key'}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                          />
                        </div>
                      </div>

                      <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={bucketForm.preferExternal}
                          onChange={e => setBucketForm(prev => ({ ...prev, preferExternal: e.target.checked }))}
                          className="w-4 h-4 mt-0.5 rounded text-emerald-500"
                        />
                        <div className="text-[11px] leading-relaxed">
                          <span className="font-bold text-slate-800 dark:text-slate-100 block">
                            上传文件时优先写入此外站存储桶
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">
                            开启后，相册/书架/其它文件上传优先存到此外站桶；不开启则仅在未绑定原生 R2 时自动回退写入。
                          </span>
                        </div>
                      </label>

                      <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/60 text-[11px] text-emerald-900 dark:text-emerald-200 leading-relaxed">
                        <span className="font-bold flex items-center gap-1 mb-0.5">
                          <Cloud className="w-3.5 h-3.5" />
                          {activeBucketPreset.name} 参数填写提示：
                        </span>
                        {activeBucketPreset.guide}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. One-Click Save & Action Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-900/60">
                  <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <KeyRound className="w-4 h-4 text-sky-500 shrink-0" />
                    <span>
                      所有密钥均使用 AES-GCM 在服务端加密保存至私有表，绝不写入公开接口或浏览器明文缓存。
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={saving || probing}
                      onClick={() => void handleResetConnectors('all')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold transition disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>清空外站配置</span>
                    </button>
                    <button
                      type="submit"
                      disabled={saving || probing}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-sm transition disabled:opacity-50"
                    >
                      <Save className="w-4 h-4" />
                      <span>{saving ? '正在保存并实时检测…' : '一键保存并真实检测接入'}</span>
                    </button>
                  </div>
                </div>
              </form>

              {/* 4. Detailed Documentation for the 6 Databases + Free Buckets */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowGuides(prev => !prev)}
                  className="w-full px-4 py-3 flex items-center justify-between text-left bg-slate-50/80 dark:bg-slate-800/60 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition"
                >
                  <span className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                    <HelpCircle className="w-4 h-4 text-sky-500" />
                    <span>6 大免费数据库接入说明（Supabase / Neon / PlanetScale / TiDB Serverless / Turso / Cloudflare D1）</span>
                  </span>
                  {showGuides ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                </button>

                {showGuides && (
                  <div className="p-4 space-y-4">
                    <div className="flex flex-wrap gap-1.5">
                      {DB_PROVIDER_GUIDES.map(item => {
                        const isTab = activeGuideTab === item.id;
                        return (
                          <button
                            key={`guide-tab-${item.id}`}
                            type="button"
                            onClick={() => setActiveGuideTab(item.id)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                              isTab
                                ? 'bg-sky-600 text-white shadow-xs'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                            }`}
                          >
                            {item.name}
                          </button>
                        );
                      })}
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-slate-100">{activeDbGuide.name}</span>
                          <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                            {activeDbGuide.freeTier}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono text-sky-600 dark:text-sky-400">{activeDbGuide.protocol}</span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{activeDbGuide.summary}</p>
                      <ol className="list-decimal list-inside space-y-1 text-slate-700 dark:text-slate-200 leading-relaxed">
                        {activeDbGuide.steps.map((step, idx) => (
                          <li key={idx}>{step}</li>
                        ))}
                      </ol>
                      <div className="flex items-start gap-1.5 pt-1 text-[11px] text-amber-700 dark:text-amber-300">
                        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{activeDbGuide.note}</span>
                      </div>
                    </div>

                    {/* Quick Comparison Matrix */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-[11px] border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                            <th className="py-2 pr-3 font-semibold">数据库服务</th>
                            <th className="py-2 pr-3 font-semibold">引擎内核</th>
                            <th className="py-2 pr-3 font-semibold">免费额度参考</th>
                            <th className="py-2 font-semibold">接入协议与探测方式</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                          <tr>
                            <td className="py-2 pr-3 font-bold">Supabase</td>
                            <td className="py-2 pr-3">PostgreSQL</td>
                            <td className="py-2 pr-3">500MB DB + 1GB 存储桶</td>
                            <td className="py-2">HTTPS PostgREST OpenAPI 鉴权验证</td>
                          </tr>
                          <tr>
                            <td className="py-2 pr-3 font-bold">Neon</td>
                            <td className="py-2 pr-3">PostgreSQL</td>
                            <td className="py-2 pr-3">0.5GB + 自动暂停省额度</td>
                            <td className="py-2">HTTPS <code className="font-mono">/sql</code> 执行 <code className="font-mono">SELECT 1</code></td>
                          </tr>
                          <tr>
                            <td className="py-2 pr-3 font-bold">PlanetScale</td>
                            <td className="py-2 pr-3">Vitess MySQL</td>
                            <td className="py-2 pr-3">高性能 Serverless MySQL</td>
                            <td className="py-2">Vitess HTTPS <code className="font-mono">CreateSession</code> 握手</td>
                          </tr>
                          <tr>
                            <td className="py-2 pr-3 font-bold">TiDB Serverless</td>
                            <td className="py-2 pr-3">分布式 MySQL</td>
                            <td className="py-2 pr-3">5GB + 5000 万 RU/月</td>
                            <td className="py-2">TiDB Cloud Data Service / HTTP SQL</td>
                          </tr>
                          <tr>
                            <td className="py-2 pr-3 font-bold">Turso</td>
                            <td className="py-2 pr-3">libSQL (SQLite)</td>
                            <td className="py-2 pr-3">9GB + 500 库 + 5亿行读</td>
                            <td className="py-2">Hrana <code className="font-mono">/v2/pipeline</code> 执行 <code className="font-mono">SELECT 1</code></td>
                          </tr>
                          <tr>
                            <td className="py-2 pr-3 font-bold">Cloudflare D1</td>
                            <td className="py-2 pr-3">边缘 SQLite</td>
                            <td className="py-2 pr-3">5GB + 每日 500 万行读</td>
                            <td className="py-2">原生 <code className="font-mono">DB</code> 绑定 / D1 REST API <code className="font-mono">SELECT 1</code></td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
