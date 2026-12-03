import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Search,
  Download,
  Plus,
  Eye,
  Pencil,
  UserPlus,
  Link as LinkIcon,
  BarChart2,
  FileText,
  Wallet,
  X,
  ChevronDown,
  Check,
  Copy,
  Crown,
  Building2,
  Users,
  Shield,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  TrendingUp,
  AlertTriangle,
  ExternalLink,
  Key,
  Trash2,
  Power,
  Network,
  ArrowRight
} from 'lucide-react';
import { Master, Broker, SubBroker, Client, Tenant } from '../types';
import { ClientDetailView } from '../components/clients/ClientDetailView';
import { AssignHierarchyModal } from '../components/modals/AssignHierarchyModal';
import { apiFetch } from '../utils/api';

export interface HierarchyViewsProps {
  level: 'masters' | 'brokers' | 'sub-brokers' | 'clients' | 'tree';
  masters: Master[];
  brokers: Broker[];
  subBrokers: SubBroker[];
  clients: Client[];
  tenants: Tenant[];
  onNavigateTab?: (tab: string) => void;
  onCreateMaster?: () => void;
  onCreateBroker?: () => void;
  onAddClient?: () => void;
  onToggleStatus?: (type: string, id: string, current: string) => Promise<void>;
  onNotify?: (message: string, type?: 'info' | 'success' | 'warning') => void;
  onOpenTradingPlatform?: (clientData?: any) => void;
  onRefresh?: () => Promise<void> | void;
  totalClientsCount?: number;
  onEntityUpdated?: (entityType: string, updated: any) => void;
  onEntityDeleted?: (entityType: string, id: string) => void;
  selectedClient?: any;
  onClearSelectedClient?: () => void;
  currentUser?: any;
}

// Initial screenshot dataset for Masters
const initialMastersData = [
  {
    id: 'MST001',
    name: 'Apex Capital Group',
    company: 'Apex Capital Ltd',
    email: 'admin@apexcapital.com',
    brokers: 12,
    clients: 847,
    turnover: '₹48.2M',
    commission: '₹241,000',
    status: 'ACTIVE',
    created: '2023-01-15',
    region: 'West (Mumbai)',
    phone: '+91 98200 44551'
  },
  {
    id: 'MST002',
    name: 'Meridian Trading',
    company: 'Meridian Holdings',
    email: 'ops@meridian.com',
    brokers: 8,
    clients: 523,
    turnover: '₹29.1M',
    commission: '₹145,500',
    status: 'ACTIVE',
    created: '2023-02-20',
    region: 'North (Delhi)',
    phone: '+91 98110 33221'
  },
  {
    id: 'MST003',
    name: 'Summit Forex',
    company: 'Summit Financial',
    email: 'admin@summitfx.com',
    brokers: 5,
    clients: 312,
    turnover: '₹17.6M',
    commission: '₹88,000',
    status: 'INACTIVE',
    created: '2023-04-10',
    region: 'South (Bangalore)',
    phone: '+91 98450 11992'
  },
  {
    id: 'MST004',
    name: 'Global Markets Ltd',
    company: 'Global Markets',
    email: 'admin@globalmarkets.com',
    brokers: 15,
    clients: 1204,
    turnover: '₹68.5M',
    commission: '₹342,500',
    status: 'ACTIVE',
    created: '2022-11-05',
    region: 'East (Kolkata)',
    phone: '+91 98300 77441'
  },
  {
    id: 'MST005',
    name: 'Pacific Trade Co',
    company: 'Pacific Holdings',
    email: 'ops@pacifictrade.com',
    brokers: 3,
    clients: 187,
    turnover: '₹9.4M',
    commission: '₹47,000',
    status: 'SUSPENDED',
    created: '2023-06-22',
    region: 'West (Ahmedabad)',
    phone: '+91 97200 55112'
  }
];

// Initial screenshot dataset for Brokers
const initialBrokersData = [
  {
    id: 'BRK001',
    name: 'Ryan Chen',
    master: 'Apex Capital Group',
    email: 'ryan.chen@apex.com',
    subBrokers: 6,
    clients: 128,
    turnover: '$8.2M',
    commission: '$41,000',
    status: 'ACTIVE',
    phone: '+1 555-0192',
    created: '2023-01-20'
  },
  {
    id: 'BRK002',
    name: 'Sarah Mitchell',
    master: 'Apex Capital Group',
    email: 's.mitchell@apex.com',
    subBrokers: 4,
    clients: 95,
    turnover: '$5.6M',
    commission: '$28,000',
    status: 'ACTIVE',
    phone: '+1 555-0184',
    created: '2023-02-14'
  },
  {
    id: 'BRK003',
    name: 'James Okafor',
    master: 'Meridian Trading',
    email: 'j.okafor@meridian.com',
    subBrokers: 3,
    clients: 67,
    turnover: '$3.8M',
    commission: '$19,000',
    status: 'ACTIVE',
    phone: '+44 20 7946 0912',
    created: '2023-03-01'
  },
  {
    id: 'BRK004',
    name: 'Priya Sharma',
    master: 'Global Markets Ltd',
    email: 'p.sharma@globalmarkets.com',
    subBrokers: 8,
    clients: 213,
    turnover: '$12.4M',
    commission: '$62,000',
    status: 'ACTIVE',
    phone: '+91 98201 11223',
    created: '2022-12-10'
  },
  {
    id: 'BRK005',
    name: 'Marcus Williams',
    master: 'Summit Forex',
    email: 'm.williams@summitfx.com',
    subBrokers: 2,
    clients: 41,
    turnover: '$2.1M',
    commission: '$10,500',
    status: 'SUSPENDED',
    phone: '+1 555-0144',
    created: '2023-04-18'
  },
  {
    id: 'BRK006',
    name: 'Elena Kovacs',
    master: 'Meridian Trading',
    email: 'e.kovacs@meridian.com',
    subBrokers: 5,
    clients: 88,
    turnover: '$5.0M',
    commission: '$25,000',
    status: 'INACTIVE',
    phone: '+49 30 123456',
    created: '2023-03-25'
  }
];

// Initial screenshot dataset for Sub-Brokers
const initialSubBrokersData = [
  {
    id: 'SBK001',
    name: 'Tom Anderson',
    parentBroker: 'Ryan Chen',
    email: 't.anderson@broker.com',
    clients: 22,
    turnover: '$1.20M',
    commission: '$6,000',
    status: 'ACTIVE',
    created: '2023-03-01',
    phone: '+1 555-0811'
  },
  {
    id: 'SBK002',
    name: 'Lisa Park',
    parentBroker: 'Ryan Chen',
    email: 'l.park@broker.com',
    clients: 18,
    turnover: '$0.98M',
    commission: '$4,900',
    status: 'ACTIVE',
    created: '2023-03-15',
    phone: '+1 555-0922'
  },
  {
    id: 'SBK003',
    name: 'Carlos Rivera',
    parentBroker: 'Sarah Mitchell',
    email: 'c.rivera@broker.com',
    clients: 15,
    turnover: '$0.82M',
    commission: '$4,100',
    status: 'ACTIVE',
    created: '2023-04-10',
    phone: '+34 91 123 4567'
  },
  {
    id: 'SBK004',
    name: 'Aisha Hassan',
    parentBroker: 'James Okafor',
    email: 'a.hassan@broker.com',
    clients: 12,
    turnover: '$0.65M',
    commission: '$3,250',
    status: 'INACTIVE',
    created: '2023-05-20',
    phone: '+971 4 123 4567'
  },
  {
    id: 'SBK005',
    name: 'David Kim',
    parentBroker: 'Priya Sharma',
    email: 'd.kim@broker.com',
    clients: 31,
    turnover: '$1.78M',
    commission: '$8,900',
    status: 'ACTIVE',
    created: '2023-02-28',
    phone: '+82 2 123 4567'
  }
];

// Initial screenshot dataset for Clients
export const initialClientsData = [
  {
    id: 'CLT001',
    name: 'Alexander Hunt',
    email: 'a.hunt@mail.com',
    master: 'Apex Capital',
    broker: 'Ryan Chen',
    subBroker: 'Tom Anderson',
    kyc: 'APPROVED',
    account: 'ACTIVE',
    balance: '₹25,400',
    netPl: '+₹3,820',
    pl: '+3820',
    phone: '+1-555-3001',
    openPositions: 2,
    totalOrders: 2,
    totalTrades: 2,
    created: '2023-04-01',
    joined: '2023-04-01'
  },
  {
    id: 'CLT002',
    name: 'Sophia Lee',
    email: 's.lee@mail.com',
    master: 'Apex Capital',
    broker: 'Ryan Chen',
    subBroker: 'Tom Anderson',
    kyc: 'APPROVED',
    account: 'ACTIVE',
    balance: '₹12,100',
    netPl: '-₹540',
    pl: '-540',
    phone: '+1 555-0102',
    openPositions: 1,
    totalOrders: 4,
    totalTrades: 3,
    created: '2023-02-10',
    joined: '2023-02-10'
  },
  {
    id: 'CLT003',
    name: 'Nathan Brooks',
    email: 'n.brooks@mail.com',
    master: 'Meridian Trading',
    broker: 'James Okafor',
    subBroker: 'Kavita Roy',
    kyc: 'PENDING',
    account: 'PENDING',
    balance: '₹5,000',
    netPl: '+₹0',
    pl: '+0',
    phone: '+44 20 7946 0103',
    openPositions: 0,
    totalOrders: 0,
    totalTrades: 0,
    created: '2023-03-05',
    joined: '2023-03-05'
  },
  {
    id: 'CLT004',
    name: 'Maya Patel',
    email: 'm.patel@mail.com',
    master: 'Global Markets',
    broker: 'Priya Sharma',
    subBroker: 'Anand Verma',
    kyc: 'APPROVED',
    account: 'ACTIVE',
    balance: '₹48,200',
    netPl: '+₹11,240',
    pl: '+11240',
    phone: '+91 98201 0104',
    openPositions: 5,
    totalOrders: 8,
    totalTrades: 7,
    created: '2022-12-15',
    joined: '2022-12-15'
  },
  {
    id: 'CLT005',
    name: 'Ethan Clarke',
    email: 'e.clarke@mail.com',
    master: 'Apex Capital',
    broker: 'Sarah Mitchell',
    subBroker: 'Tom Anderson',
    kyc: 'REJECTED',
    account: 'SUSPENDED',
    balance: '₹0',
    netPl: '+₹0',
    pl: '+0',
    phone: '+1 555-0105',
    openPositions: 0,
    totalOrders: 1,
    totalTrades: 0,
    created: '2023-04-02',
    joined: '2023-04-02'
  },
  {
    id: 'CLT006',
    name: 'Isabella Torres',
    email: 'i.torres@mail.com',
    master: 'Global Markets',
    broker: 'Priya Sharma',
    subBroker: 'Anand Verma',
    kyc: 'APPROVED',
    account: 'ACTIVE',
    balance: '₹31,500',
    netPl: '+₹5,680',
    pl: '+5680',
    phone: '+34 91 123 0106',
    openPositions: 2,
    totalOrders: 3,
    totalTrades: 3,
    created: '2023-02-18',
    joined: '2023-02-18'
  }
];

// Normalization helpers to ensure both initial static mock data and backend API entities render seamlessly without crashes
const deriveReferralCode = (prefix: 'MST' | 'BRK' | 'SUB', item: any): string => {
  if (item?.referralCode) return String(item.referralCode).toUpperCase();
  if (item?.referral_code) return String(item.referral_code).toUpperCase();
  if (item?.code && /^(MST|BRK|SUB)-[A-Z0-9]{3,}$/i.test(String(item.code))) {
    return String(item.code).toUpperCase();
  }
  const tail = String(item?.id || '0001').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(-4).padStart(4, '0');
  return `${prefix}-${tail}`;
};

const normalizeMaster = (m: any) => {
  const id = String(m.id || `MST-${Math.random().toString().slice(2, 6)}`);
  const referralCode = deriveReferralCode('MST', { ...m, id });
  return {
    ...m,
    id,
    referralCode,
    referral_code: referralCode,
    name: m.name || m.tenant_name || 'Master Admin',
    company: m.company || m.companyName || m.tenant_name || (m.name ? `${m.name} Capital Ltd` : 'Master Corp'),
    email: m.email || 'master@tradematrix.io',
    brokers: typeof m.brokers === 'number' ? m.brokers : (m.brokers_count ?? 0),
    clients: typeof m.clients === 'number' ? m.clients : (m.clients_count ?? 0),
    turnover: m.turnover || '₹0',
    commission: m.commission || m.commission_earned || '₹0',
    commissionShare: m.commissionShare !== undefined ? Number(m.commissionShare) : (m.commission_share !== undefined ? Number(m.commission_share) : (parseFloat(String(m.commission || '').replace(/[^0-9.]/g, '')) || 0)),
    commission_share: m.commission_share !== undefined ? Number(m.commission_share) : (m.commissionShare !== undefined ? Number(m.commissionShare) : (parseFloat(String(m.commission || '').replace(/[^0-9.]/g, '')) || 0)),
    status: (m.status || 'ACTIVE').toUpperCase(),
    created: m.created || m.created_at || m.createdDate || new Date().toISOString().split('T')[0],
    region: m.region || 'North India',
    phone: m.phone || '+91 98000 00000',
    tenant_id: m.tenant_id,
    tenant_name: m.tenant_name
  };
};

const normalizeBroker = (b: any) => {
  const id = String(b.id || `BRK-${Math.random().toString().slice(2, 6)}`);
  const referralCode = deriveReferralCode('BRK', { ...b, id });
  return {
    ...b,
    id,
    referralCode,
    referral_code: referralCode,
    name: b.name || 'Broker Admin',
    master: b.master || b.masterName || b.master_name || b.parent_master_name || 'Master Admin',
    masterId: b.masterId || b.master_id,
    master_id: b.masterId || b.master_id,
    company: b.company || b.companyName || b.tenant_name || b.name || 'Broker Services',
    email: b.email || 'broker@tradematrix.io',
    subBrokers: typeof b.subBrokers === 'number' ? b.subBrokers : (b.sub_brokers_count ?? 0),
    clients: typeof b.clients === 'number' ? b.clients : (b.clients_count ?? 0),
    turnover: b.turnover || '₹0',
    commission: b.commission || b.commission_earned || '₹0',
    commissionShare: b.commissionShare !== undefined ? Number(b.commissionShare) : (b.commission_share !== undefined ? Number(b.commission_share) : (parseFloat(String(b.commission || '').replace(/[^0-9.]/g, '')) || 0)),
    commission_share: b.commission_share !== undefined ? Number(b.commission_share) : (b.commissionShare !== undefined ? Number(b.commissionShare) : (parseFloat(String(b.commission || '').replace(/[^0-9.]/g, '')) || 0)),
    status: (b.status || 'ACTIVE').toUpperCase(),
    created: b.created || b.created_at || b.createdDate || new Date().toISOString().split('T')[0],
    phone: b.phone || '+91 98000 00000',
    tenant_id: b.tenant_id,
    tenant_name: b.tenant_name
  };
};

const normalizeSubBroker = (sb: any) => {
  const id = String(sb.id || `SBRK-${Math.random().toString().slice(2, 6)}`);
  const referralCode = deriveReferralCode('SUB', { ...sb, id });
  return {
    ...sb,
    id,
    referralCode,
    referral_code: referralCode,
    name: sb.name || 'Sub-Broker Admin',
    parentBroker: sb.parentBroker || sb.brokerName || sb.broker_name || sb.parent_broker_name || 'Broker Admin',
    brokerId: sb.brokerId || sb.broker_id,
    broker_id: sb.brokerId || sb.broker_id,
    masterId: sb.masterId || sb.master_id,
    master_id: sb.masterId || sb.master_id,
    email: sb.email || 'subbroker@tradematrix.io',
    clients: typeof sb.clients === 'number' ? sb.clients : (sb.clients_count ?? 0),
    turnover: sb.turnover || '₹0',
    commission: sb.commission || sb.commission_earned || '₹0',
    commissionShare: sb.commissionShare !== undefined ? Number(sb.commissionShare) : (sb.commission_share !== undefined ? Number(sb.commission_share) : (parseFloat(String(sb.commission || '').replace(/[^0-9.]/g, '')) || 0)),
    commission_share: sb.commission_share !== undefined ? Number(sb.commission_share) : (sb.commissionShare !== undefined ? Number(sb.commissionShare) : (parseFloat(String(sb.commission || '').replace(/[^0-9.]/g, '')) || 0)),
    status: (sb.status || 'ACTIVE').toUpperCase(),
    created: sb.created || sb.created_at || sb.createdDate || new Date().toISOString().split('T')[0],
    phone: sb.phone || '+91 98000 00000',
    tenant_id: sb.tenant_id,
    tenant_name: sb.tenant_name
  };
};

const normalizeClient = (c: any) => {
  const cleanEmail = (c.email || 'trader@tradematrix.io')
    .replace(/^usr-[a-zA-Z0-9]+-[a-zA-Z0-9]+-/i, '')
    .replace(/^usr-tnt-\d+-/i, '');
  const cleanPhone = (c.phone || '+91 98000 00000')
    .replace(/^usr-[a-zA-Z0-9]+-[a-zA-Z0-9]+-/i, '')
    .replace(/^usr-tnt-\d+-/i, '');

  return {
    ...c,
    id: String(c.id || `CLI-${Math.random().toString().slice(2, 6)}`),
    name: c.name || 'Client Trader',
    email: cleanEmail,
    phone: cleanPhone,
    master: c.master || c.masterName || c.master_name || 'Master Admin',
    broker: c.broker || c.brokerName || c.broker_name || 'Broker Admin',
    subBroker: c.subBroker || c.sub_broker_name || c.parent_sub_broker_name || 'Sub-Broker Admin',
    account: (c.account || c.status || 'ACTIVE').toUpperCase(),
    kyc: (c.kyc || c.kyc_status || 'PENDING').toUpperCase(),
    balance: c.balance || (c.wallet_balance !== undefined ? `₹${Number(c.wallet_balance).toLocaleString('en-IN')}` : '₹0'),
    equity: c.equity || (c.available_margin !== undefined ? `₹${Number(c.available_margin).toLocaleString('en-IN')}` : '₹0'),
    margin: c.margin || '₹0',
    pl: c.pl || (c.todays_pl !== undefined ? (c.todays_pl >= 0 ? `+₹${c.todays_pl}` : `-₹${Math.abs(c.todays_pl)}`) : '+₹0'),
    trades: typeof c.trades === 'number' ? c.trades : (c.open_positions_count ?? 0),
    joined: c.joined || c.created_at || c.created || new Date().toISOString().split('T')[0],
    tenant_id: c.tenant_id,
    tenant_name: c.tenant_name
  };
};

export const HierarchyViews: React.FC<HierarchyViewsProps> = ({
  level,
  masters: propMasters,
  brokers: propBrokers,
  subBrokers: propSubBrokers,
  clients: propClients,
  onNavigateTab,
  onCreateMaster,
  onCreateBroker,
  onAddClient,
  onToggleStatus,
  onNotify,
  onOpenTradingPlatform,
  onRefresh,
  totalClientsCount,
  onEntityUpdated,
  onEntityDeleted,
  selectedClient: propSelectedClient,
  onClearSelectedClient,
  currentUser
}) => {
  const canCreate = React.useMemo(() => {
    const role = currentUser?.role || 'SUPER_ADMIN';
    if (role === 'SUPER_ADMIN' || role === 'PLATFORM_OWNER' || role === 'ADMIN' || role === 'TENANT_ADMIN') {
      return true;
    }
    if (role === 'MASTER') {
      return level === 'brokers' || level === 'sub-brokers' || level === 'clients';
    }
    if (role === 'BROKER') {
      return level === 'sub-brokers' || level === 'clients';
    }
    return false;
  }, [currentUser?.role, level]);

  const canManageStatus = React.useMemo(() => {
    const role = currentUser?.role || 'SUPER_ADMIN';
    return role !== 'SUB_BROKER' && role !== 'CLIENT';
  }, [currentUser?.role]);

  const canResetPassword = React.useMemo(() => {
    const role = (currentUser?.role || 'SUPER_ADMIN').toUpperCase();
    if (role === 'SUPER_ADMIN' || role === 'PLATFORM_OWNER' || role === 'ADMIN' || role === 'TENANT_ADMIN') {
      return true;
    }
    if (role === 'MASTER') {
      return level === 'brokers' || level === 'sub-brokers' || level === 'clients';
    }
    if (role === 'BROKER') {
      return level === 'sub-brokers' || level === 'clients';
    }
    return false;
  }, [currentUser?.role, level]);

  const canDeleteEntity = React.useMemo(() => {
    const role = (currentUser?.role || 'SUPER_ADMIN').toUpperCase();
    if (role === 'SUPER_ADMIN' || role === 'PLATFORM_OWNER' || role === 'ADMIN' || role === 'TENANT_ADMIN') {
      return true;
    }
    if (role === 'MASTER') {
      return level === 'brokers' || level === 'sub-brokers' || level === 'clients';
    }
    if (role === 'BROKER') {
      return level === 'sub-brokers' || level === 'clients';
    }
    return false;
  }, [currentUser?.role, level]);

  // Local state for entities ensuring live PostgreSQL data and empty states are synchronized
  const [mastersList, setMastersList] = useState(() => (propMasters || []).map(normalizeMaster));
  const [brokersList, setBrokersList] = useState(() => (propBrokers || []).map(normalizeBroker));
  const [subBrokersList, setSubBrokersList] = useState(() => (propSubBrokers || []).map(normalizeSubBroker));
  const [clientsList, setClientsList] = useState(() => (propClients || []).map(normalizeClient));
  const [activeClientDetail, setActiveClientDetail] = useState<any | null>(() => propSelectedClient || null);

  React.useEffect(() => {
    if (propSelectedClient) {
      setActiveClientDetail(propSelectedClient);
    }
  }, [propSelectedClient]);

  // Synchronize state with real API data passed via props
  React.useEffect(() => {
    if (propMasters !== undefined) {
      setMastersList(propMasters.map(normalizeMaster));
    }
  }, [propMasters]);

  React.useEffect(() => {
    if (propBrokers !== undefined) {
      setBrokersList(propBrokers.map(normalizeBroker));
    }
  }, [propBrokers]);

  React.useEffect(() => {
    if (propSubBrokers !== undefined) {
      setSubBrokersList(propSubBrokers.map(normalizeSubBroker));
    }
  }, [propSubBrokers]);

  React.useEffect(() => {
    if (propClients !== undefined && !usingServerPaginationRef.current) {
      setClientsList(propClients.map(normalizeClient));
    }
  }, [propClients]);

  // Search and dropdown filters
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 50;
  const [serverTotalClients, setServerTotalClients] = useState<number>(() => totalClientsCount ?? (propClients?.length || 0));
  const usingServerPaginationRef = useRef(false);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [kycFilter, setKycFilter] = useState('ALL');
  const [accountFilter, setAccountFilter] = useState('ALL');

  useEffect(() => {
    if (totalClientsCount !== undefined && !usingServerPaginationRef.current) {
      setServerTotalClients(totalClientsCount);
    }
  }, [totalClientsCount]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, kycFilter, accountFilter, level]);

  // Server-side SQL pagination & search for Clients (eliminates loading 7,300+ clients into memory)
  useEffect(() => {
    if (level !== 'clients') return;
    const hasSearchOrFilter = searchQuery.trim() !== '' || kycFilter !== 'ALL' || accountFilter !== 'ALL';
    if (currentPage === 1 && !hasSearchOrFilter) {
      if (usingServerPaginationRef.current) {
        usingServerPaginationRef.current = false;
        if (propClients !== undefined) {
          setClientsList(propClients.map(normalizeClient));
        }
        if (totalClientsCount !== undefined) {
          setServerTotalClients(totalClientsCount);
        }
      }
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          page: String(currentPage),
          limit: String(pageSize),
          paginated: '1'
        });
        if (searchQuery.trim()) params.set('search', searchQuery.trim());
        if (accountFilter !== 'ALL') params.set('status', accountFilter);
        if (kycFilter !== 'ALL') params.set('kycStatus', kycFilter);

        const res = await apiFetch(`/api/admin/clients?${params.toString()}`, { signal: controller.signal });
        if (!res.ok) return;
        const payload = await res.json();
        const rawList = Array.isArray(payload) ? payload : (Array.isArray(payload?.clients) ? payload.clients : []);
        const total = Array.isArray(payload)
          ? (parseInt(res.headers.get('X-Total-Count') || '0', 10) || rawList.length)
          : Number(payload?.total ?? rawList.length);
        usingServerPaginationRef.current = true;
        setClientsList(rawList.map(normalizeClient));
        setServerTotalClients(total);
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          console.warn('[HierarchyViews] Client page fetch warning:', err?.message || err);
        }
      }
    }, searchQuery.trim() ? 250 : 0);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [level, currentPage, searchQuery, kycFilter, accountFilter, propClients, totalClientsCount]);

  // Interactive Modals State
  const [selectedEntity, setSelectedEntity] = useState<any | null>(null);
  const [modalType, setModalType] = useState<
    'view' | 'edit' | 'create' | 'link' | 'stats' | 'wallet' | 'kyc' | 'reset-password' | 'delete' | 'assign-hierarchy' | 'reassign-master' | 'reassign-broker' | null
  >(null);

  // Delete Entity Modal State (top-level hooks)
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // Reassignment Modal State (top-level hooks)
  const [isReassigning, setIsReassigning] = useState(false);
  const [reassignTargetId, setReassignTargetId] = useState('');
  const [reassignError, setReassignError] = useState('');

  // Reset Password Modal State (top-level hooks)
  const [resetPasswordValue, setResetPasswordValue] = useState('');
  const [resetPasswordConfirm, setResetPasswordConfirm] = useState('');
  const [resetPasswordSubmitting, setResetPasswordSubmitting] = useState(false);
  const [resetPasswordError, setResetPasswordError] = useState('');

  // Form state for creating or editing
  const [formData, setFormData] = useState<any>({});

  const notify = (msg: string, type: 'info' | 'success' | 'warning' = 'info') => {
    if (onNotify) {
      onNotify(msg, type);
    }
  };

  const executeToggleStatus = async (entity: any) => {
    if (!canManageStatus) {
      notify('You do not have permission to modify status.', 'warning');
      return;
    }
    const current = (entity.status || entity.account || 'ACTIVE').toUpperCase();
    const nextStatus = current === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';

    const applyStatusLocally = (targetStatus: string) => {
      if (level === 'masters') {
        setMastersList(prev => prev.map(m => m.id === entity.id ? { ...m, status: targetStatus } : m));
      } else if (level === 'brokers') {
        setBrokersList(prev => prev.map(b => b.id === entity.id ? { ...b, status: targetStatus } : b));
      } else if (level === 'sub-brokers') {
        setSubBrokersList(prev => prev.map(s => s.id === entity.id ? { ...s, status: targetStatus } : s));
      } else if (level === 'clients') {
        setClientsList(prev => prev.map(c => c.id === entity.id ? { ...c, account: targetStatus, status: targetStatus } : c));
      }
      if (selectedEntity && selectedEntity.id === entity.id) {
        setSelectedEntity({ ...selectedEntity, status: targetStatus, account: targetStatus });
      }
    };

    applyStatusLocally(nextStatus);
    try {
      if (onToggleStatus) {
        await onToggleStatus(level, entity.id, current);
      } else {
        const res = await apiFetch(`/api/admin/${level}/${encodeURIComponent(entity.id)}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: nextStatus })
        });
        if (!res.ok) throw new Error('Status update failed');
        notify(`${entity.name} status updated to ${nextStatus}`, 'success');
      }
    } catch {
      applyStatusLocally(current);
      if (!onToggleStatus) {
        notify(`Failed to update status for ${entity.name}`, 'warning');
      }
    }
  };

  // Status Badge Helper matching screenshot palette
  const renderStatusBadge = (status: string) => {
    const s = (status || '').toUpperCase();
    if (s === 'ACTIVE') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold tracking-wide bg-[#06261f] border border-[#065f46] text-[#34d399]">
          ACTIVE
        </span>
      );
    }
    if (s === 'INACTIVE') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold tracking-wide bg-[#192233] border border-[#334155] text-slate-400">
          INACTIVE
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold tracking-wide bg-[#310e18] border border-[#7f1d1d] text-[#f87171]">
        SUSPENDED
      </span>
    );
  };

  // KYC Badge Helper matching screenshot palette
  const renderKycBadge = (status: string) => {
    const s = (status || '').toUpperCase();
    if (s === 'APPROVED') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold tracking-wide bg-[#06261f] border border-[#065f46] text-[#34d399]">
          APPROVED
        </span>
      );
    }
    if (s === 'PENDING') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold tracking-wide bg-[#2f220d] border border-[#785012] text-[#fbbf24]">
          PENDING
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold tracking-wide bg-[#310e18] border border-[#7f1d1d] text-[#f87171]">
        REJECTED
      </span>
    );
  };

  // Account Badge Helper matching screenshot palette
  const renderAccountBadge = (status: string) => {
    const s = (status || '').toUpperCase();
    if (s === 'ACTIVE') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold tracking-wide bg-[#06261f] border border-[#065f46] text-[#34d399]">
          ACTIVE
        </span>
      );
    }
    if (s === 'PENDING') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold tracking-wide bg-[#2f220d] border border-[#785012] text-[#fbbf24]">
          PENDING
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold tracking-wide bg-[#310e18] border border-[#7f1d1d] text-[#f87171]">
        SUSPENDED
      </span>
    );
  };

  // P&L formatting (+green, -red)
  const renderPL = (pl: string | number) => {
    const str = String(pl);
    const isNegative = str.startsWith('-');
    return (
      <span
        className={`font-mono font-medium ${
          isNegative ? 'text-[#f87171]' : 'text-[#34d399]'
        }`}
      >
        {str}
      </span>
    );
  };

  // Filtered lists with bulletproof optional chaining & fallback string conversions
  const filteredMasters = useMemo(() => {
    return mastersList.filter(item => {
      const q = searchQuery.toLowerCase();
      const matchQuery =
        !searchQuery ||
        (item.id || '').toLowerCase().includes(q) ||
        (item.name || '').toLowerCase().includes(q) ||
        (item.company || item.tenant_name || '').toLowerCase().includes(q) ||
        (item.email || '').toLowerCase().includes(q);
      const itemStatus = (item.status || 'ACTIVE').toUpperCase();
      const matchStatus =
        statusFilter === 'ALL' || itemStatus === statusFilter.toUpperCase();
      return matchQuery && matchStatus;
    });
  }, [mastersList, searchQuery, statusFilter]);

  const filteredBrokers = useMemo(() => {
    return brokersList.filter(item => {
      const q = searchQuery.toLowerCase();
      const matchQuery =
        !searchQuery ||
        (item.id || '').toLowerCase().includes(q) ||
        (item.name || '').toLowerCase().includes(q) ||
        (item.master || item.master_name || '').toLowerCase().includes(q) ||
        (item.email || '').toLowerCase().includes(q);
      const itemStatus = (item.status || 'ACTIVE').toUpperCase();
      const matchStatus =
        statusFilter === 'ALL' || itemStatus === statusFilter.toUpperCase();
      return matchQuery && matchStatus;
    });
  }, [brokersList, searchQuery, statusFilter]);

  const filteredSubBrokers = useMemo(() => {
    return subBrokersList.filter(item => {
      const q = searchQuery.toLowerCase();
      const matchQuery =
        !searchQuery ||
        (item.id || '').toLowerCase().includes(q) ||
        (item.name || '').toLowerCase().includes(q) ||
        (item.parentBroker || item.broker_name || '').toLowerCase().includes(q) ||
        (item.email || '').toLowerCase().includes(q);
      const itemStatus = (item.status || 'ACTIVE').toUpperCase();
      const matchStatus =
        statusFilter === 'ALL' || itemStatus === statusFilter.toUpperCase();
      return matchQuery && matchStatus;
    });
  }, [subBrokersList, searchQuery, statusFilter]);

  const filteredClients = useMemo(() => {
    return clientsList.filter(item => {
      const q = searchQuery.toLowerCase();
      const matchQuery =
        !searchQuery ||
        (item.id || '').toLowerCase().includes(q) ||
        (item.name || '').toLowerCase().includes(q) ||
        (item.email || '').toLowerCase().includes(q) ||
        (item.master || item.master_name || '').toLowerCase().includes(q) ||
        (item.broker || item.broker_name || '').toLowerCase().includes(q);
      const itemKyc = (item.kyc || item.kyc_status || 'PENDING').toUpperCase();
      const itemAccount = (item.account || item.status || 'ACTIVE').toUpperCase();
      const matchKyc =
        kycFilter === 'ALL' || itemKyc === kycFilter.toUpperCase();
      const matchAccount =
        accountFilter === 'ALL' || itemAccount === accountFilter.toUpperCase();
      return matchQuery && matchKyc && matchAccount;
    });
  }, [clientsList, searchQuery, kycFilter, accountFilter]);

  const effectiveClientsTotal = usingServerPaginationRef.current
    ? Math.max(serverTotalClients, filteredClients.length)
    : Math.max(filteredClients.length, (searchQuery.trim() || kycFilter !== 'ALL' || accountFilter !== 'ALL') ? 0 : serverTotalClients);
  const totalPages = Math.ceil(effectiveClientsTotal / pageSize) || 1;
  const paginatedClients = useMemo(() => {
    if (usingServerPaginationRef.current || filteredClients.length <= pageSize) {
      return filteredClients.slice(0, pageSize);
    }
    return filteredClients.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  }, [filteredClients, currentPage, pageSize]);

  // CSV Export Handler
  const handleExport = () => {
    let dataToExport: any[] = [];
    let filename = '';

    if (level === 'masters') {
      dataToExport = filteredMasters;
      filename = 'masters-export.csv';
    } else if (level === 'brokers') {
      dataToExport = filteredBrokers;
      filename = 'brokers-export.csv';
    } else if (level === 'sub-brokers') {
      dataToExport = filteredSubBrokers;
      filename = 'sub-brokers-export.csv';
    } else if (level === 'clients') {
      dataToExport = filteredClients;
      filename = 'clients-export.csv';
    }

    if (dataToExport.length === 0) {
      notify('No records to export', 'warning');
      return;
    }

    const headers = Object.keys(dataToExport[0]).join(',');
    const rows = dataToExport.map(row => Object.values(row).join(',')).join('\n');
    const blob = new Blob([`${headers}\n${rows}`], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    notify(`Exported ${dataToExport.length} ${level} records to ${filename}`, 'success');
  };

  // Open Create Modal
  const handleOpenCreate = () => {
    if (!canCreate) {
      notify('You do not have permission to create this entity.', 'warning');
      return;
    }
    if (level === 'masters' && onCreateMaster) {
      // Also provide local form support if needed
      setFormData({
        id: `MST00${mastersList.length + 1}`,
        name: '',
        company: '',
        email: '',
        phone: '',
        password: '',
        status: 'ACTIVE',
        brokers: 0,
        clients: 0,
        turnover: '₹0.0M',
        commission: '₹0'
      });
      setModalType('create');
    } else if (level === 'brokers' && onCreateBroker) {
      setFormData({
        id: `BRK00${brokersList.length + 1}`,
        name: '',
        master: mastersList[0]?.name || 'Apex Capital Group',
        email: '',
        phone: '',
        password: '',
        status: 'ACTIVE',
        subBrokers: 0,
        clients: 0,
        turnover: '$0.0M',
        commission: '$0'
      });
      setModalType('create');
    } else if (level === 'sub-brokers') {
      setFormData({
        id: `SBK00${subBrokersList.length + 1}`,
        name: '',
        parentBroker: brokersList[0]?.name || 'Ryan Chen',
        email: '',
        phone: '',
        password: '',
        status: 'ACTIVE',
        clients: 0,
        turnover: '$0.0M',
        commission: '$0'
      });
      setModalType('create');
    } else if (level === 'clients' && onAddClient) {
      setFormData({
        id: `CLT00${clientsList.length + 1}`,
        name: '',
        email: '',
        phone: '',
        password: '',
        master: mastersList[0]?.name || 'Apex Capital',
        broker: brokersList[0]?.name || 'Ryan Chen',
        subBroker: subBrokersList[0]?.name || 'Sub-Broker Admin',
        subBrokerId: subBrokersList[0]?.id || 'SBK001',
        kyc: 'PENDING',
        account: 'ACTIVE',
        balance: '$10,000',
        pl: '+0'
      });
      setModalType('create');
    } else {
      setFormData({
        id: `NEW-${Date.now().toString().slice(-4)}`,
        status: 'ACTIVE',
        password: '',
        phone: ''
      });
      setModalType('create');
    }
  };

  // Save Created Entity
  const handleSaveCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name) {
      notify('Please provide a name', 'warning');
      return;
    }

    const today = new Date().toISOString().split('T')[0];

    try {
      if (level === 'masters') {
        const newMaster = {
          id: formData.id || `MST00${mastersList.length + 1}`,
          name: formData.name,
          company: formData.company || `${formData.name} Ltd`,
          email: formData.email || `admin@${formData.name.toLowerCase().replace(/\s+/g, '')}.com`,
          brokers: Number(formData.brokers) || 0,
          clients: Number(formData.clients) || 0,
          turnover: formData.turnover || '₹0.0M',
          commission: formData.commission || '₹0',
          commissionShare: formData.commission || '₹0',
          status: formData.status || 'ACTIVE',
          created: today,
          region: formData.region || 'West (Mumbai)',
          phone: formData.phone || '+91 98000 00000',
          password: formData.password || 'Password@123'
        };
        const res = await fetch('/api/admin/masters', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newMaster)
        });
        const saved = res.ok ? await res.json() : newMaster;
        setMastersList([saved, ...mastersList]);
        notify(`Master ${saved.name} (${saved.id}) created successfully!`, 'success');
        onRefresh?.();
      } else if (level === 'brokers') {
        const selectedMaster = mastersList.find(m => m.id === formData.masterId || m.name === formData.master || m.id === formData.master);
        const resolvedMasterName = formData.masterName || selectedMaster?.name || formData.master || 'Apex Capital Group';
        const resolvedMasterId = formData.masterId || selectedMaster?.id || 'MST001';
        const newBroker = {
          id: formData.id || `BRK00${brokersList.length + 1}`,
          name: formData.name,
          master: resolvedMasterName,
          masterName: resolvedMasterName,
          masterId: resolvedMasterId,
          parentMaster: resolvedMasterName,
          email: formData.email || `broker@${formData.name.toLowerCase().replace(/\s+/g, '')}.com`,
          subBrokers: Number(formData.subBrokers) || 0,
          clients: Number(formData.clients) || 0,
          turnover: formData.turnover || '$0.0M',
          commission: formData.commission || '$0',
          commissionShare: formData.commission || '$0',
          status: formData.status || 'ACTIVE',
          created: today,
          phone: formData.phone || '+91 98111 00000',
          password: formData.password || 'Password@123'
        };
        const res = await fetch('/api/admin/brokers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newBroker)
        });
        const saved = res.ok ? await res.json() : newBroker;
        setBrokersList([saved, ...brokersList]);
        notify(`Broker ${saved.name} (${saved.id}) registered!`, 'success');
        onRefresh?.();
      } else if (level === 'sub-brokers') {
        const selectedBroker = brokersList.find(b => b.id === formData.brokerId || b.name === formData.parentBroker || b.id === formData.parentBroker);
        const resolvedBrokerName = formData.brokerName || selectedBroker?.name || formData.parentBroker || 'Ryan Chen';
        const resolvedBrokerId = formData.brokerId || selectedBroker?.id || 'BRK001';
        const newSub = {
          id: formData.id || `SBK00${subBrokersList.length + 1}`,
          name: formData.name,
          parentBroker: resolvedBrokerName,
          brokerName: resolvedBrokerName,
          brokerId: resolvedBrokerId,
          broker_id: resolvedBrokerId,
          email: formData.email || `sub@${formData.name.toLowerCase().replace(/\s+/g, '')}.com`,
          clients: Number(formData.clients) || 0,
          turnover: formData.turnover || '$0.0M',
          commission: formData.commission || '$0',
          commissionShare: formData.commission || '$0',
          status: formData.status || 'ACTIVE',
          created: today,
          phone: formData.phone || '+91 98222 00000',
          password: formData.password || 'Password@123'
        };
        const res = await fetch('/api/admin/sub-brokers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newSub)
        });
        const saved = res.ok ? await res.json() : newSub;
        setSubBrokersList([saved, ...subBrokersList]);
        notify(`Sub-Broker ${saved.name} (${saved.id}) added!`, 'success');
        onRefresh?.();
      } else if (level === 'clients') {
        const selectedBroker = brokersList.find(b => b.name === formData.broker || b.id === formData.broker || b.id === formData.brokerId);
        const selectedSub = subBrokersList.find(sb => sb.id === formData.subBrokerId || sb.name === formData.subBroker || sb.id === formData.subBroker);
        const newClient = {
          id: formData.id || `CLT00${clientsList.length + 1}`,
          name: formData.name,
          email: (formData.email || 'client@mail.com').trim().toLowerCase(),
          master: formData.master || 'Apex Capital',
          broker: selectedBroker?.name || formData.broker || 'Ryan Chen',
          broker_id: selectedBroker?.id || formData.brokerId || 'BRK001',
          sub_broker_id: selectedSub?.id || formData.subBrokerId || 'SBK001',
          sub_broker_name: selectedSub?.name || formData.subBroker || 'Sub-Broker Admin',
          kyc: formData.kyc || 'PENDING',
          account: formData.account || 'ACTIVE',
          balance: formData.balance || '$10,000',
          pl: '+0',
          openPositions: 0,
          created: today,
          phone: formData.phone || '+91 98333 00000',
          password: formData.password || 'Password@123'
        };
        const res = await fetch('/api/admin/clients', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newClient)
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          const errMsg = errData.message || errData.error || 'Failed to onboard client';
          notify(errMsg, 'warning');
          return;
        }
        const saved = await res.json();
        setClientsList([saved, ...clientsList]);
        notify(`Client ${saved.name} (${saved.id}) onboarded!`, 'success');
        onRefresh?.();
      }
    } catch {
      notify(`Failed to save ${level} entity`, 'warning');
    }

    setModalType(null);
  };

  // Save Edited Entity
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEntity) return;

    const commShare = formData.commissionShare !== undefined && formData.commissionShare !== ''
      ? Number(formData.commissionShare)
      : (formData.commission_share !== undefined && formData.commission_share !== '' ? Number(formData.commission_share) : undefined);

    const payload = {
      ...formData,
      ...(commShare !== undefined ? {
        commissionShare: commShare,
        commission_share: commShare,
        commission: `${commShare}%`
      } : {})
    };

    try {
      const res = await apiFetch(`/api/admin/${level}/${encodeURIComponent(selectedEntity.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || errData.error || `Failed to update ${level} entity`);
      }
      const data = await res.json().catch(() => payload);
      const merged = { ...selectedEntity, ...data, ...payload };

      if (level === 'masters') {
        setMastersList(prev =>
          prev.map(m => (m.id === selectedEntity.id ? merged : m))
        );
        onEntityUpdated?.('masters', merged);
        notify(`Updated master ${data.name || selectedEntity.name}`, 'success');
      } else if (level === 'brokers') {
        setBrokersList(prev =>
          prev.map(b => (b.id === selectedEntity.id ? merged : b))
        );
        onEntityUpdated?.('brokers', merged);
        notify(`Updated broker ${data.name || selectedEntity.name}`, 'success');
      } else if (level === 'sub-brokers') {
        setSubBrokersList(prev =>
          prev.map(s => (s.id === selectedEntity.id ? merged : s))
        );
        onEntityUpdated?.('sub-brokers', merged);
        notify(`Updated sub-broker ${data.name || selectedEntity.name}`, 'success');
      } else if (level === 'clients') {
        const normalizedMerged = normalizeClient(merged);
        setClientsList(prev =>
          prev.map(c => (c.id === selectedEntity.id ? normalizedMerged : c))
        );
        onEntityUpdated?.('clients', normalizedMerged);
        notify(`Updated client ${data.name || selectedEntity.name}`, 'success');
      }
    } catch (err: any) {
      notify(err?.message || `Failed to update ${level} entity`, 'warning');
    }

    setModalType(null);
    setSelectedEntity(null);
  };

  const handleExecuteReassignMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEntity || !reassignTargetId) return;
    setIsReassigning(true);
    setReassignError('');
    try {
      const res = await apiFetch(`/api/admin/brokers/${encodeURIComponent(selectedEntity.id)}/reassign`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ masterId: reassignTargetId })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || data.error || 'Failed to reassign broker');

      const targetMaster = mastersList.find(m => m.id === reassignTargetId);
      const masterName = targetMaster?.name || data?.broker?.masterName || reassignTargetId;
      const targetEntityId = selectedEntity.id;
      const targetEntityName = selectedEntity.name;

      setBrokersList(prev =>
        prev.map(b => b.id === targetEntityId ? {
          ...b,
          master_id: reassignTargetId,
          masterId: reassignTargetId,
          master_name: masterName,
          masterName: masterName,
          parentMaster: masterName
        } : b)
      );
      setSubBrokersList(prev =>
        prev.map(sb => ((sb as any).broker_id === targetEntityId || (sb as any).brokerId === targetEntityId) ? {
          ...sb,
          master_id: reassignTargetId,
          masterId: reassignTargetId,
          master_name: masterName,
          masterName: masterName
        } : sb)
      );
      setClientsList(prev =>
        prev.map(c => ((c as any).broker_id === targetEntityId || (c as any).brokerId === targetEntityId) ? {
          ...c,
          master_id: reassignTargetId,
          masterId: reassignTargetId,
          master_name: masterName,
          masterName: masterName,
          master: masterName
        } : c)
      );
      onEntityUpdated?.('brokers', {
        id: targetEntityId,
        master_id: reassignTargetId,
        masterId: reassignTargetId,
        master_name: masterName,
        masterName: masterName,
        parentMaster: masterName
      });
      setModalType(null);
      setSelectedEntity(null);
      notify(`Broker ${targetEntityName} reassigned to Master ${masterName}`, 'success');
    } catch (err: any) {
      setReassignError(err.message || 'Error reassigning broker');
      notify(err.message || 'Error reassigning broker', 'warning');
    } finally {
      setIsReassigning(false);
    }
  };

  const handleExecuteReassignBroker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEntity || !reassignTargetId) return;
    setIsReassigning(true);
    setReassignError('');
    try {
      const res = await apiFetch(`/api/admin/sub-brokers/${encodeURIComponent(selectedEntity.id)}/reassign`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brokerId: reassignTargetId })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || data.error || 'Failed to reassign sub-broker');

      const targetBroker = brokersList.find(b => b.id === reassignTargetId);
      const brokerName = targetBroker?.name || data?.subBroker?.brokerName || reassignTargetId;
      const parentMasterId = (targetBroker as any)?.master_id || (targetBroker as any)?.masterId || data?.subBroker?.masterId;
      const parentMasterName = (targetBroker as any)?.master_name || (targetBroker as any)?.masterName || data?.subBroker?.masterName;
      const targetEntityId = selectedEntity.id;
      const targetEntityName = selectedEntity.name;

      setSubBrokersList(prev =>
        prev.map(sb => sb.id === targetEntityId ? {
          ...sb,
          broker_id: reassignTargetId,
          brokerId: reassignTargetId,
          broker_name: brokerName,
          brokerName: brokerName,
          parentBroker: brokerName,
          ...(parentMasterId ? { master_id: parentMasterId, masterId: parentMasterId } : {}),
          ...(parentMasterName ? { master_name: parentMasterName, masterName: parentMasterName } : {})
        } : sb)
      );
      setClientsList(prev =>
        prev.map(c => ((c as any).sub_broker_id === targetEntityId || (c as any).subBrokerId === targetEntityId) ? {
          ...c,
          broker_id: reassignTargetId,
          brokerId: reassignTargetId,
          broker_name: brokerName,
          brokerName: brokerName,
          broker: brokerName,
          ...(parentMasterId ? { master_id: parentMasterId, masterId: parentMasterId } : {}),
          ...(parentMasterName ? { master_name: parentMasterName, masterName: parentMasterName, master: parentMasterName } : {})
        } : c)
      );
      onEntityUpdated?.('sub-brokers', {
        id: targetEntityId,
        broker_id: reassignTargetId,
        brokerId: reassignTargetId,
        broker_name: brokerName,
        brokerName: brokerName,
        parentBroker: brokerName,
        ...(parentMasterId ? { master_id: parentMasterId, masterId: parentMasterId } : {}),
        ...(parentMasterName ? { master_name: parentMasterName, masterName: parentMasterName } : {})
      });
      setModalType(null);
      setSelectedEntity(null);
      notify(`Sub-Broker ${targetEntityName} reassigned to Broker ${brokerName}`, 'success');
    } catch (err: any) {
      setReassignError(err.message || 'Error reassigning sub-broker');
      notify(err.message || 'Error reassigning sub-broker', 'warning');
    } finally {
      setIsReassigning(false);
    }
  };

  // Quick Action Buttons
  const handleQuickAction = (action: string, entity: any) => {
    setSelectedEntity(entity);
    if (action === 'view') {
      if (level === 'clients') {
        setActiveClientDetail(entity);
        return;
      }
      setModalType('view');
    } else if (action === 'edit') {
      const commShare = entity.commissionShare !== undefined
        ? entity.commissionShare
        : (entity.commission_share !== undefined
          ? entity.commission_share
          : (parseFloat(String(entity.commission || '').replace(/[^0-9.]/g, '')) || 0));

      setFormData({
        ...entity,
        commissionShare: commShare,
        commission_share: commShare,
        masterId: entity.masterId || entity.master_id || '',
        brokerId: entity.brokerId || entity.broker_id || ''
      });
      setModalType('edit');
    } else if (action === 'reassign-master') {
      setSelectedEntity(entity);
      setReassignTargetId(entity.masterId || entity.master_id || (mastersList[0]?.id || ''));
      setReassignError('');
      setModalType('reassign-master');
    } else if (action === 'reassign-broker') {
      setSelectedEntity(entity);
      setReassignTargetId(entity.brokerId || entity.broker_id || (brokersList[0]?.id || ''));
      setReassignError('');
      setModalType('reassign-broker');
    } else if (action === 'link') {
      setModalType('link');
    } else if (action === 'stats') {
      setModalType('stats');
    } else if (action === 'wallet') {
      setFormData({ amount: '1000', type: 'DEPOSIT' });
      setModalType('wallet');
    } else if (action === 'kyc') {
      setModalType('kyc');
    } else if (action === 'reset-password') {
      setResetPasswordValue('');
      setResetPasswordConfirm('');
      setResetPasswordError('');
      setModalType('reset-password');
    } else if (action === 'delete') {
      setDeleteError('');
      setModalType('delete');
    } else if (action === 'userplus' || action === 'assign-hierarchy') {
      if (level === 'clients') {
        setSelectedEntity(entity);
        setModalType('assign-hierarchy');
      } else {
        notify(`Provisioning downline delegate under ${entity.name}...`, 'info');
      }
    }
  };

  const handleDeleteEntity = async () => {
    if (!selectedEntity) return;
    setIsDeleting(true);
    setDeleteError('');
    try {
      const res = await fetch(`/api/admin/${level}/${encodeURIComponent(selectedEntity.id)}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || data.error || `Failed to delete ${level} entity`);
      }

      if (level === 'masters') {
        setMastersList(prev => prev.filter(m => m.id !== selectedEntity.id));
      } else if (level === 'brokers') {
        setBrokersList(prev => prev.filter(b => b.id !== selectedEntity.id));
      } else if (level === 'sub-brokers') {
        setSubBrokersList(prev => prev.filter(s => s.id !== selectedEntity.id));
      } else if (level === 'clients') {
        setClientsList(prev => prev.filter(c => c.id !== selectedEntity.id));
        setServerTotalClients(prev => Math.max(0, prev - 1));
      }

      onEntityDeleted?.(level, selectedEntity.id);
      notify(data.message || `Successfully removed ${selectedEntity.name}`, 'success');
      setModalType(null);
      setSelectedEntity(null);
    } catch (err: any) {
      setDeleteError(err?.message || 'Deletion failed');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCopyReferralCode = (code: string, name: string) => {
    navigator.clipboard?.writeText?.(code).catch(() => {});
    notify(`Copied referral code ${code} for ${name}`, 'success');
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEntity) return;
    setResetPasswordError('');
    if (resetPasswordValue.trim().length < 6) {
      setResetPasswordError('New password must be at least 6 characters.');
      return;
    }
    if (resetPasswordValue !== resetPasswordConfirm) {
      setResetPasswordError('Passwords do not match.');
      return;
    }
    setResetPasswordSubmitting(true);
    try {
      const entityTypeMap: Record<string, string> = {
        masters: 'master',
        brokers: 'broker',
        'sub-brokers': 'sub_broker',
        clients: 'client'
      };
      const res = await fetch(`/api/admin/users/${encodeURIComponent(selectedEntity.id)}/reset-password`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          newPassword: resetPasswordValue.trim(),
          entityType: entityTypeMap[level] || level,
          email: selectedEntity.email
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setResetPasswordError(data.message || data.error || 'Failed to reset password.');
        return;
      }
      notify(data.message || `Password reset for ${selectedEntity.name} and synced across platforms.`, 'success');
      setModalType(null);
      setResetPasswordValue('');
      setResetPasswordConfirm('');
    } catch (err: any) {
      setResetPasswordError(err?.message || 'Network error resetting password.');
    } finally {
      setResetPasswordSubmitting(false);
    }
  };

  // If viewing a client detail, render the dedicated ClientDetailView
  if (level === 'clients' && activeClientDetail) {
    return (
      <ClientDetailView
        client={activeClientDetail}
        onBack={() => {
          setActiveClientDetail(null);
          onClearSelectedClient?.();
        }}
        onNavigateDashboard={() => {
          if (onNavigateTab) {
            onNavigateTab('dashboard');
          } else {
            setActiveClientDetail(null);
            onClearSelectedClient?.();
          }
        }}
        onNotify={notify}
        onOpenTradingPlatform={onOpenTradingPlatform}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* 1. Page Header (Title + Subtitle + Action Button) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">
            {level === 'masters' && 'Masters'}
            {level === 'brokers' && 'Brokers'}
            {level === 'sub-brokers' && 'Sub-Brokers'}
            {level === 'clients' && 'Clients'}
            {level === 'tree' && 'Downline Hierarchy Tree'}
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {level === 'masters' && `${mastersList.length} total masters registered`}
            {level === 'brokers' && `${brokersList.length} registered brokers`}
            {level === 'sub-brokers' && `${subBrokersList.length} registered sub-brokers`}
            {level === 'clients' && `${effectiveClientsTotal} registered clients`}
            {level === 'tree' && 'Visual 4-tier delegation tree'}
          </p>
        </div>

        {level !== 'tree' && canCreate && (
          <button
            onClick={handleOpenCreate}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 bg-[#1d4ed8] hover:bg-blue-600 font-semibold text-xs text-white rounded-lg transition-colors shadow-sm cursor-pointer w-full sm:w-auto shrink-0"
          >
            <Plus size={14} className="stroke-[2.5]" />
            <span>
              {level === 'masters' && 'Create Master'}
              {level === 'brokers' && 'Create Broker'}
              {level === 'sub-brokers' && 'Add Sub-Broker'}
              {level === 'clients' && 'Add Client'}
            </span>
          </button>
        )}
      </div>

      {/* 2. Filter Bar (Search Input + Dropdown Filters + Export Button) */}
      {level !== 'tree' && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-3 flex-1 flex-wrap">
            {/* Search input with exact placeholder */}
            <div className="relative w-full sm:w-64">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={
                  level === 'masters'
                    ? 'Search masters...'
                    : level === 'brokers'
                    ? 'Search brokers...'
                    : level === 'sub-brokers'
                    ? 'Search sub-brokers...'
                    : 'Search clients...'
                }
                className="w-full pl-9 pr-3 py-1.5 bg-[#0b1220] border border-[#142038] rounded-lg text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>

            {/* Status Dropdown (Masters, Brokers, Sub-Brokers) */}
            {level !== 'clients' && (
              <div className="relative">
                <select
                  value={statusFilter}
                  onChange={e => setStatusFilter(e.target.value)}
                  className="appearance-none bg-[#0b1220] border border-[#142038] rounded-lg pl-3 pr-8 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="ALL">All Status</option>
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                  <option value="SUSPENDED">SUSPENDED</option>
                </select>
                <ChevronDown
                  size={13}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"
                />
              </div>
            )}

            {/* Clients specific filters: All KYC & All Accounts */}
            {level === 'clients' && (
              <>
                <div className="relative">
                  <select
                    value={kycFilter}
                    onChange={e => setKycFilter(e.target.value)}
                    className="appearance-none bg-[#0b1220] border border-[#142038] rounded-lg pl-3 pr-8 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-blue-500 cursor-pointer"
                  >
                    <option value="ALL">All KYC</option>
                    <option value="APPROVED">APPROVED</option>
                    <option value="PENDING">PENDING</option>
                    <option value="REJECTED">REJECTED</option>
                  </select>
                  <ChevronDown
                    size={13}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"
                  />
                </div>

                <div className="relative">
                  <select
                    value={accountFilter}
                    onChange={e => setAccountFilter(e.target.value)}
                    className="appearance-none bg-[#0b1220] border border-[#142038] rounded-lg pl-3 pr-8 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-blue-500 cursor-pointer"
                  >
                    <option value="ALL">All Accounts</option>
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="PENDING">PENDING</option>
                    <option value="SUSPENDED">SUSPENDED</option>
                  </select>
                  <ChevronDown
                    size={13}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"
                  />
                </div>
              </>
            )}
          </div>

          {/* Export Button matching screenshot */}
          <button
            onClick={handleExport}
            className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#0b1220] hover:bg-[#111c33] border border-[#142038] rounded-lg text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <Download size={13} className="text-slate-400" />
            <span>Export</span>
          </button>
        </div>
      )}

      {/* 3. Tables Matching Screenshots */}

      {/* MASTERS TABLE (Screenshot 1) */}
      {level === 'masters' && (
        <div className="bg-[#070e1b] border border-[#121d33] rounded-xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[920px]">
              <thead>
                <tr className="border-b border-[#121d33] text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-[#060c18]">
                  <th className="py-3 px-4">MASTER ID</th>
                  <th className="py-3 px-4">REFERRAL CODE</th>
                  <th className="py-3 px-4">NAME</th>
                  <th className="py-3 px-4">COMPANY</th>
                  <th className="py-3 px-4">EMAIL</th>
                  <th className="py-3 px-4">BROKERS</th>
                  <th className="py-3 px-4">CLIENTS</th>
                  <th className="py-3 px-4">TURNOVER</th>
                  <th className="py-3 px-4">COMMISSION</th>
                  <th className="py-3 px-4">STATUS</th>
                  <th className="py-3 px-4">CREATED</th>
                  <th className="py-3 px-4 text-right">ACTIONS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#101a2e]">
                {filteredMasters.map(master => (
                  <tr
                    key={master.id}
                    className="hover:bg-[#0c1527] transition-colors group"
                  >
                    <td className="py-3.5 px-4 font-mono font-medium text-[#38bdf8] cursor-pointer hover:underline">
                      <span onClick={() => handleQuickAction('view', master)}>
                        {master.id}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleCopyReferralCode(master.referralCode, master.name)}
                        title="Copy Referral Code for downline signup"
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-blue-500/10 border border-blue-500/25 text-blue-300 font-mono text-[11px] hover:bg-blue-500/20 transition-colors cursor-pointer"
                      >
                        <span>{master.referralCode}</span>
                        <Copy size={11} className="text-blue-400" />
                      </button>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-slate-100 whitespace-nowrap">
                      {master.name}
                    </td>
                    <td className="py-3.5 px-4 text-slate-300 whitespace-nowrap">
                      {master.company}
                    </td>
                    <td className="py-3.5 px-4 text-slate-400 font-normal">
                      {master.email}
                    </td>
                    <td className="py-3.5 px-4 text-slate-200 font-medium">
                      {master.brokers}
                    </td>
                    <td className="py-3.5 px-4 text-slate-200 font-medium">
                      {Number(master.clients || 0).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-200 font-medium">
                      {master.turnover}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-medium text-[#34d399]">
                      {master.commission}
                    </td>
                    <td className="py-3.5 px-4">
                      {renderStatusBadge(master.status)}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-400 text-[11px]">
                      {master.created}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2 text-slate-400">
                        <button
                          onClick={() => handleQuickAction('view', master)}
                          title="View Details"
                          className="hover:text-white transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                        >
                          <Eye size={13} />
                        </button>
                        <button
                          onClick={() => handleQuickAction('edit', master)}
                          title="Edit Master"
                          className="hover:text-blue-400 transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          onClick={() => handleQuickAction('userplus', master)}
                          title="Add Broker"
                          className="hover:text-emerald-400 transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                        >
                          <UserPlus size={13} />
                        </button>
                        <button
                          onClick={() => handleQuickAction('link', master)}
                          title="API / Domain Keys"
                          className="hover:text-purple-400 transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                        >
                          <LinkIcon size={13} />
                        </button>
                        <button
                          onClick={() => handleQuickAction('stats', master)}
                          title="Performance & Turnover"
                          className="hover:text-amber-400 transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                        >
                          <BarChart2 size={13} />
                        </button>
                        {canResetPassword && (
                          <button
                            onClick={() => handleQuickAction('reset-password', master)}
                            title="Reset Password"
                            className="hover:text-amber-300 transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                          >
                            <Key size={13} />
                          </button>
                        )}
                        {canManageStatus && (
                          <button
                            onClick={() => executeToggleStatus(master)}
                            title={master.status === 'ACTIVE' ? 'Suspend Master' : 'Activate Master'}
                            className={`transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer ${
                              master.status === 'ACTIVE' ? 'hover:text-amber-400 text-slate-400' : 'hover:text-emerald-400 text-amber-400'
                            }`}
                          >
                            <Power size={13} />
                          </button>
                        )}
                        {canDeleteEntity && (
                          <button
                            onClick={() => handleQuickAction('delete', master)}
                            title="Delete Master (Reassign Downline)"
                            className="hover:text-rose-400 transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredMasters.length === 0 && (
                  <tr>
                    <td colSpan={12} className="py-8 text-center text-slate-500">
                      No masters found matching filter criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* BROKERS TABLE (Screenshot 2) */}
      {level === 'brokers' && (
        <div className="bg-[#070e1b] border border-[#121d33] rounded-xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[920px]">
              <thead>
                <tr className="border-b border-[#121d33] text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-[#060c18]">
                  <th className="py-3 px-4">BROKER ID</th>
                  <th className="py-3 px-4">REFERRAL CODE</th>
                  <th className="py-3 px-4">NAME</th>
                  <th className="py-3 px-4">MASTER</th>
                  <th className="py-3 px-4">EMAIL</th>
                  <th className="py-3 px-4">SUB-BROKERS</th>
                  <th className="py-3 px-4">CLIENTS</th>
                  <th className="py-3 px-4">TURNOVER</th>
                  <th className="py-3 px-4">COMMISSION</th>
                  <th className="py-3 px-4">STATUS</th>
                  <th className="py-3 px-4 text-right">ACTIONS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#101a2e]">
                {filteredBrokers.map(broker => (
                  <tr
                    key={broker.id}
                    className="hover:bg-[#0c1527] transition-colors group"
                  >
                    <td className="py-3.5 px-4 font-mono font-medium text-[#38bdf8] cursor-pointer hover:underline">
                      <span onClick={() => handleQuickAction('view', broker)}>
                        {broker.id}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleCopyReferralCode(broker.referralCode, broker.name)}
                        title="Copy Referral Code for downline signup"
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-blue-500/10 border border-blue-500/25 text-blue-300 font-mono text-[11px] hover:bg-blue-500/20 transition-colors cursor-pointer"
                      >
                        <span>{broker.referralCode}</span>
                        <Copy size={11} className="text-blue-400" />
                      </button>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-slate-100 whitespace-nowrap">
                      {broker.name}
                    </td>
                    <td className="py-3.5 px-4 text-slate-300 whitespace-nowrap">
                      {(broker as any).masterName || (broker as any).parentMaster || broker.master || (broker as any).master_name || 'Unassigned'}
                    </td>
                    <td className="py-3.5 px-4 text-slate-400 font-normal">
                      {broker.email}
                    </td>
                    <td className="py-3.5 px-4 text-slate-200 font-medium">
                      {broker.subBrokers}
                    </td>
                    <td className="py-3.5 px-4 text-slate-200 font-medium">
                      {broker.clients}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-200 font-medium">
                      {broker.turnover}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-medium text-[#34d399]">
                      {broker.commission}
                    </td>
                    <td className="py-3.5 px-4">
                      {renderStatusBadge(broker.status)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2 text-slate-400">
                        <button
                          onClick={() => handleQuickAction('view', broker)}
                          title="View Details"
                          className="hover:text-white transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                        >
                          <Eye size={13} />
                        </button>
                        <button
                          onClick={() => handleQuickAction('edit', broker)}
                          title="Edit Broker"
                          className="hover:text-blue-400 transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          onClick={() => handleQuickAction('reassign-master', broker)}
                          title="Reassign Master"
                          className="hover:text-purple-400 transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                        >
                          <Network size={13} />
                        </button>
                        <button
                          onClick={() => handleQuickAction('userplus', broker)}
                          title="Add Sub-Broker"
                          className="hover:text-emerald-400 transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                        >
                          <UserPlus size={13} />
                        </button>
                        <button
                          onClick={() => handleQuickAction('link', broker)}
                          title="API Keys / Downline"
                          className="hover:text-purple-400 transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                        >
                          <LinkIcon size={13} />
                        </button>
                        <button
                          onClick={() => handleQuickAction('stats', broker)}
                          title="Turnover Performance"
                          className="hover:text-amber-400 transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                        >
                          <BarChart2 size={13} />
                        </button>
                        {canResetPassword && (
                          <button
                            onClick={() => handleQuickAction('reset-password', broker)}
                            title="Reset Password"
                            className="hover:text-amber-300 transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                          >
                            <Key size={13} />
                          </button>
                        )}
                        {canManageStatus && (
                          <button
                            onClick={() => executeToggleStatus(broker)}
                            title={broker.status === 'ACTIVE' ? 'Suspend Broker' : 'Activate Broker'}
                            className={`transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer ${
                              broker.status === 'ACTIVE' ? 'hover:text-amber-400 text-slate-400' : 'hover:text-emerald-400 text-amber-400'
                            }`}
                          >
                            <Power size={13} />
                          </button>
                        )}
                        {canDeleteEntity && (
                          <button
                            onClick={() => handleQuickAction('delete', broker)}
                            title="Delete Broker (Reassign Downline)"
                            className="hover:text-rose-400 transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredBrokers.length === 0 && (
                  <tr>
                    <td colSpan={11} className="py-8 text-center text-slate-500">
                      No brokers found matching filter criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-BROKERS TABLE (Screenshot 3) */}
      {level === 'sub-brokers' && (
        <div className="bg-[#070e1b] border border-[#121d33] rounded-xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[880px]">
              <thead>
                <tr className="border-b border-[#121d33] text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-[#060c18]">
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-4">REFERRAL CODE</th>
                  <th className="py-3 px-4">NAME</th>
                  <th className="py-3 px-4">PARENT BROKER</th>
                  <th className="py-3 px-4">EMAIL</th>
                  <th className="py-3 px-4">CLIENTS</th>
                  <th className="py-3 px-4">TURNOVER</th>
                  <th className="py-3 px-4">COMMISSION</th>
                  <th className="py-3 px-4">STATUS</th>
                  <th className="py-3 px-4">CREATED</th>
                  <th className="py-3 px-4 text-right">ACTIONS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#101a2e]">
                {filteredSubBrokers.map(sub => (
                  <tr
                    key={sub.id}
                    className="hover:bg-[#0c1527] transition-colors group"
                  >
                    <td className="py-3.5 px-4 font-mono font-medium text-[#38bdf8] cursor-pointer hover:underline">
                      <span onClick={() => handleQuickAction('view', sub)}>
                        {sub.id}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleCopyReferralCode(sub.referralCode, sub.name)}
                        title="Copy Referral Code for downline signup"
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-blue-500/10 border border-blue-500/25 text-blue-300 font-mono text-[11px] hover:bg-blue-500/20 transition-colors cursor-pointer"
                      >
                        <span>{sub.referralCode}</span>
                        <Copy size={11} className="text-blue-400" />
                      </button>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-slate-100 whitespace-nowrap">
                      {sub.name}
                    </td>
                    <td className="py-3.5 px-4 text-slate-300 whitespace-nowrap">
                      {(sub as any).brokerName || sub.parentBroker || (sub as any).parent_broker || (sub as any).broker || 'Unassigned'}
                    </td>
                    <td className="py-3.5 px-4 text-slate-400 font-normal">
                      {sub.email}
                    </td>
                    <td className="py-3.5 px-4 text-slate-200 font-medium">
                      {sub.clients}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-200 font-medium">
                      {sub.turnover}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-medium text-[#34d399]">
                      {sub.commission}
                    </td>
                    <td className="py-3.5 px-4">
                      {renderStatusBadge(sub.status)}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-400 text-[11px]">
                      {sub.created}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2 text-slate-400">
                        <button
                          onClick={() => handleQuickAction('view', sub)}
                          title="View Details"
                          className="hover:text-white transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                        >
                          <Eye size={13} />
                        </button>
                        <button
                          onClick={() => handleQuickAction('edit', sub)}
                          title="Edit Sub-Broker"
                          className="hover:text-blue-400 transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          onClick={() => handleQuickAction('reassign-broker', sub)}
                          title="Reassign Broker"
                          className="hover:text-purple-400 transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                        >
                          <Network size={13} />
                        </button>
                        {canResetPassword && (
                          <button
                            onClick={() => handleQuickAction('reset-password', sub)}
                            title="Reset Password"
                            className="hover:text-amber-300 transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                          >
                            <Key size={13} />
                          </button>
                        )}
                        {canManageStatus && (
                          <button
                            onClick={() => executeToggleStatus(sub)}
                            title={sub.status === 'ACTIVE' ? 'Suspend Sub-Broker' : 'Activate Sub-Broker'}
                            className={`transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer ${
                              sub.status === 'ACTIVE' ? 'hover:text-amber-400 text-slate-400' : 'hover:text-emerald-400 text-amber-400'
                            }`}
                          >
                            <Power size={13} />
                          </button>
                        )}
                        {canDeleteEntity && (
                          <button
                            onClick={() => handleQuickAction('delete', sub)}
                            title="Delete Sub-Broker (Reassign Downline)"
                            className="hover:text-rose-400 transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredSubBrokers.length === 0 && (
                  <tr>
                    <td colSpan={11} className="py-8 text-center text-slate-500">
                      No sub-brokers found matching filter criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CLIENTS TABLE (Screenshot 4) */}
      {level === 'clients' && (
        <div className="bg-[#070e1b] border border-[#121d33] rounded-xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[950px]">
              <thead>
                <tr className="border-b border-[#121d33] text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-[#060c18]">
                  <th className="py-3 px-4">CLIENT ID</th>
                  <th className="py-3 px-4">NAME</th>
                  <th className="py-3 px-4">EMAIL</th>
                  <th className="py-3 px-4">MASTER</th>
                  <th className="py-3 px-4">BROKER</th>
                  <th className="py-3 px-4">KYC</th>
                  <th className="py-3 px-4">ACCOUNT</th>
                  <th className="py-3 px-4">BALANCE</th>
                  <th className="py-3 px-4">P&L</th>
                  <th className="py-3 px-4 text-right">ACTIONS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#101a2e]">
                {paginatedClients.map(client => (
                  <tr
                    key={client.id}
                    className="hover:bg-[#0c1527] transition-colors group"
                  >
                    <td className="py-3.5 px-4 font-mono font-medium text-[#38bdf8] cursor-pointer hover:underline">
                      <span onClick={() => setActiveClientDetail(client)}>
                        {client.id}
                      </span>
                    </td>
                    <td 
                      onClick={() => setActiveClientDetail(client)}
                      className="py-3.5 px-4 font-bold text-slate-100 whitespace-nowrap cursor-pointer hover:text-blue-400 hover:underline"
                    >
                      {client.name}
                    </td>
                    <td className="py-3.5 px-4 text-slate-400 font-normal">
                      {client.email}
                    </td>
                    <td className="py-3.5 px-4 text-slate-300 whitespace-nowrap">
                      {client.master}
                    </td>
                    <td className="py-3.5 px-4 text-slate-300 whitespace-nowrap">
                      {client.broker}
                    </td>
                    <td className="py-3.5 px-4">
                      {renderKycBadge(client.kyc)}
                    </td>
                    <td className="py-3.5 px-4">
                      {renderAccountBadge(client.account)}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-200 font-medium">
                      {client.balance}
                    </td>
                    <td className="py-3.5 px-4">
                      {renderPL(client.pl)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2 text-slate-400">
                        <button
                          onClick={() => handleQuickAction('view', client)}
                          title="View Portfolio & Profile Details"
                          className="hover:text-white transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                        >
                          <Eye size={13} />
                        </button>
                        {onOpenTradingPlatform && (
                          <button
                            onClick={() => onOpenTradingPlatform(client)}
                            title="Launch Trading Platform for this client"
                            className="hover:text-blue-400 hover:bg-blue-500/10 text-blue-400/80 transition-colors p-1 rounded cursor-pointer"
                          >
                            <ExternalLink size={13} />
                          </button>
                        )}
                        <button
                          onClick={() => handleQuickAction('edit', client)}
                          title="Edit Client"
                          className="hover:text-blue-400 transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          onClick={() => handleQuickAction('kyc', client)}
                          title="KYC Compliance Docs"
                          className="hover:text-emerald-400 transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                        >
                          <FileText size={13} />
                        </button>
                        <button
                          onClick={() => handleQuickAction('wallet', client)}
                          title="Deposit / Adjust Funds"
                          className="hover:text-amber-400 transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                        >
                          <Wallet size={13} />
                        </button>
                        <button
                          onClick={() => handleQuickAction('assign-hierarchy', client)}
                          title="Assign / Transfer Hierarchy"
                          className="hover:text-purple-400 transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                        >
                          <UserPlus size={13} />
                        </button>
                        {canResetPassword && (
                          <button
                            onClick={() => handleQuickAction('reset-password', client)}
                            title="Reset Password"
                            className="hover:text-amber-300 transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                          >
                            <Key size={13} />
                          </button>
                        )}
                        {canManageStatus && (
                          <button
                            onClick={() => executeToggleStatus(client)}
                            title={(client.status === 'ACTIVE' || client.account === 'ACTIVE') ? 'Suspend Client' : 'Activate Client'}
                            className={`transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer ${
                              (client.status === 'ACTIVE' || client.account === 'ACTIVE') ? 'hover:text-amber-400 text-slate-400' : 'hover:text-emerald-400 text-amber-400'
                            }`}
                          >
                            <Power size={13} />
                          </button>
                        )}
                        {canDeleteEntity && (
                          <button
                            onClick={() => handleQuickAction('delete', client)}
                            title="Delete Client"
                            className="hover:text-rose-400 transition-colors p-1 rounded hover:bg-slate-800/50 cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredClients.length === 0 && (
                  <tr>
                    <td colSpan={10} className="py-8 text-center text-slate-500">
                      No clients found matching filter criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {effectiveClientsTotal > pageSize && (
            <div className="px-4 py-3 border-t border-[#121d33] flex items-center justify-between text-xs text-slate-400 bg-[#060c18]">
              <div>
                Showing {((currentPage - 1) * pageSize) + 1} to {Math.min(currentPage * pageSize, effectiveClientsTotal)} of {effectiveClientsTotal} clients
              </div>
              <div className="flex items-center gap-2">
                <button
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded bg-[#0f172a] hover:bg-[#1e293b] disabled:opacity-40 disabled:cursor-not-allowed border border-[#1e293b] text-slate-200"
                >
                  Previous
                </button>
                <span className="text-slate-300 font-medium">Page {currentPage} of {totalPages}</span>
                <button
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  className="px-2.5 py-1 rounded bg-[#0f172a] hover:bg-[#1e293b] disabled:opacity-40 disabled:cursor-not-allowed border border-[#1e293b] text-slate-200"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TREE VIEW (Downline Tree) */}
      {level === 'tree' && (
        <div className="bg-[#070e1b] border border-[#121d33] rounded-xl p-5 space-y-4">
          <div className="text-slate-300 text-xs">
            Multi-tier delegation relationship view from Master entities down to Brokers, Sub-Brokers, and Clients:
          </div>

          <div className="space-y-3">
            {mastersList.map(m => (
              <div
                key={m.id}
                className="bg-[#0b1324] border border-[#14213d] rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
                      <Crown size={15} />
                    </div>
                    <div>
                      <div className="font-bold text-white text-xs flex items-center gap-2">
                        <span>{m.name}</span>
                        <span className="text-[#38bdf8] font-mono text-[11px]">{m.id}</span>
                        {renderStatusBadge(m.status)}
                      </div>
                      <div className="text-[10px] text-slate-400">{m.company} • {m.email}</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-slate-400">Turnover: <span className="font-mono text-slate-200">{m.turnover}</span></div>
                    <div className="text-[10px] text-emerald-400 font-mono">Commission: {m.commission}</div>
                  </div>
                </div>

                {/* Brokers under this master */}
                <div className="pl-6 border-l-2 border-[#16274a] space-y-2">
                  {brokersList
                    .filter(b => b.master === m.name)
                    .map(b => (
                      <div
                        key={b.id}
                        className="bg-[#0d172e] border border-[#162547] rounded-lg p-2.5 flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <Building2 size={13} className="text-blue-400" />
                          <span className="font-semibold text-slate-200">{b.name}</span>
                          <span className="text-[#38bdf8] font-mono text-[10px]">({b.id})</span>
                          {renderStatusBadge(b.status)}
                        </div>
                        <div className="font-mono text-[11px] text-slate-300">
                          Turnover: {b.turnover} • Comm: <span className="text-emerald-400">{b.commission}</span>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. MODALS */}

      {/* VIEW DETAILS MODAL */}
      {modalType === 'view' && selectedEntity && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-[#0b1426] border border-[#172647] rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between p-4 border-b border-[#142340]">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 font-mono text-xs font-bold">
                  {selectedEntity.id}
                </div>
                <div>
                  <h3 className="font-bold text-white text-sm">
                    {selectedEntity.name}
                  </h3>
                  <p className="text-[11px] text-slate-400 capitalize">
                    {level.slice(0, -1)} Profile & Hierarchy Details
                  </p>
                </div>
              </div>
              <button
                onClick={() => setModalType(null)}
                className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#121f3b] transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-[#080e1c] p-3 rounded-xl border border-[#121f3b]">
                <div>
                  <span className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">Status</span>
                  <div className="mt-1">{renderStatusBadge(selectedEntity.status || selectedEntity.account)}</div>
                </div>
                {selectedEntity.kyc && (
                  <div>
                    <span className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">KYC Compliance</span>
                    <div className="mt-1">{renderKycBadge(selectedEntity.kyc)}</div>
                  </div>
                )}
                <div>
                  <span className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">Email Address</span>
                  <div className="text-slate-200 font-medium truncate mt-0.5">{selectedEntity.email}</div>
                </div>
                <div>
                  <span className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">Phone / Contact</span>
                  <div className="text-slate-200 font-medium mt-0.5">{selectedEntity.phone || '+1 555-0199'}</div>
                </div>
              </div>

              {selectedEntity.referralCode && (
                <div className="p-3 rounded-xl bg-[#080e1c] border border-blue-500/25 flex items-center justify-between gap-3">
                  <div>
                    <span className="text-slate-400 text-[10px] uppercase font-bold tracking-wider block">
                      Downline Referral Code (Client Signup)
                    </span>
                    <span className="text-blue-300 font-mono font-bold text-sm tracking-wide">
                      {selectedEntity.referralCode}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyReferralCode(selectedEntity.referralCode, selectedEntity.name)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-blue-300 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Copy size={12} />
                    <span>Copy Code</span>
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                {selectedEntity.company && (
                  <div className="p-2.5 rounded-lg bg-[#0d162a] border border-[#152342]">
                    <span className="text-slate-400 text-[10px] block">Company Entity</span>
                    <span className="text-white font-semibold text-xs">{selectedEntity.company}</span>
                  </div>
                )}
                {(selectedEntity.master || selectedEntity.masterName || selectedEntity.parentMaster) && (
                  <div className="p-2.5 rounded-lg bg-[#0d162a] border border-[#152342]">
                    <span className="text-slate-400 text-[10px] block">Parent Master</span>
                    <span className="text-white font-semibold text-xs">{selectedEntity.masterName || selectedEntity.parentMaster || selectedEntity.master}</span>
                  </div>
                )}
                {(selectedEntity.broker || selectedEntity.parentBroker || selectedEntity.brokerName) && (
                  <div className="p-2.5 rounded-lg bg-[#0d162a] border border-[#152342]">
                    <span className="text-slate-400 text-[10px] block">Parent Broker</span>
                    <span className="text-white font-semibold text-xs">{selectedEntity.brokerName || selectedEntity.parentBroker || selectedEntity.broker}</span>
                  </div>
                )}
                {selectedEntity.turnover && (
                  <div className="p-2.5 rounded-lg bg-[#0d162a] border border-[#152342]">
                    <span className="text-slate-400 text-[10px] block">Total Turnover</span>
                    <span className="text-slate-200 font-mono font-bold text-xs">{selectedEntity.turnover}</span>
                  </div>
                )}
                {selectedEntity.commission && (
                  <div className="p-2.5 rounded-lg bg-[#0d162a] border border-[#152342]">
                    <span className="text-slate-400 text-[10px] block">Accrued Commission</span>
                    <span className="text-[#34d399] font-mono font-bold text-xs">{selectedEntity.commission}</span>
                  </div>
                )}
                {selectedEntity.balance && (
                  <div className="p-2.5 rounded-lg bg-[#0d162a] border border-[#152342]">
                    <span className="text-slate-400 text-[10px] block">Current Balance</span>
                    <span className="text-slate-200 font-mono font-bold text-xs">{selectedEntity.balance}</span>
                  </div>
                )}
                {selectedEntity.pl !== undefined && (
                  <div className="p-2.5 rounded-lg bg-[#0d162a] border border-[#152342]">
                    <span className="text-slate-400 text-[10px] block">Trading P&L</span>
                    <div className="mt-0.5">{renderPL(selectedEntity.pl)}</div>
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 border-t border-[#142340] bg-[#091122] flex items-center justify-between">
              <span className="text-[11px] text-slate-500 font-mono">
                Created: {selectedEntity.created || selectedEntity.created_at || selectedEntity.joined || new Date().toISOString().split('T')[0]}
              </span>
              <div className="flex items-center gap-2">
                {canResetPassword && (
                  <button
                    type="button"
                    onClick={() => handleQuickAction('reset-password', selectedEntity)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 transition-colors cursor-pointer"
                  >
                    <Key size={12} />
                    <span>Reset Password</span>
                  </button>
                )}
                {canManageStatus && (
                  <button
                    type="button"
                    onClick={() => executeToggleStatus(selectedEntity)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      (selectedEntity.status === 'ACTIVE' || selectedEntity.account === 'ACTIVE')
                        ? 'bg-rose-950/60 hover:bg-rose-900 border border-rose-600/40 text-rose-300'
                        : 'bg-emerald-950/60 hover:bg-emerald-900 border border-emerald-600/40 text-emerald-300'
                    }`}
                  >
                    {(selectedEntity.status === 'ACTIVE' || selectedEntity.account === 'ACTIVE') ? 'Suspend Entity' : 'Activate Entity'}
                  </button>
                )}
                {canDeleteEntity && (
                  <button
                    type="button"
                    onClick={() => handleQuickAction('delete', selectedEntity)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 transition-colors cursor-pointer"
                  >
                    <Trash2 size={12} />
                    <span>Delete</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  className="px-4 py-1.5 bg-[#172545] hover:bg-[#1f315a] text-slate-200 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CREATE ENTITY MODAL */}
      {modalType === 'create' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-[#0b1426] border border-[#172647] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between p-4 border-b border-[#142340]">
              <h3 className="font-bold text-white text-sm">
                {level === 'masters' && 'Create Master Account'}
                {level === 'brokers' && 'Create New Broker'}
                {level === 'sub-brokers' && 'Add Sub-Broker'}
                {level === 'clients' && 'Onboard Client'}
              </h3>
              <button
                onClick={() => setModalType(null)}
                className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#121f3b] transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveCreate} className="p-4 space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 text-[11px] mb-1 font-medium">
                  {level === 'masters' ? 'Master / Entity Name' : 'Full Name'}
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Apex Global Trading"
                  value={formData.name || ''}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-1.5 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>

              {level === 'masters' && (
                <div>
                  <label className="block text-slate-400 text-[11px] mb-1 font-medium">
                    Company Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Apex Capital Ltd"
                    value={formData.company || ''}
                    onChange={e => setFormData({ ...formData, company: e.target.value })}
                    className="w-full px-3 py-1.5 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                  />
                </div>
              )}

              {level === 'brokers' && (
                <div>
                  <label className="block text-slate-400 text-[11px] mb-1 font-medium">
                    Assign Parent Master
                  </label>
                  <select
                    value={formData.master || formData.masterName || (mastersList[0]?.name || '')}
                    onChange={e => {
                      const sel = mastersList.find(m => m.name === e.target.value || m.id === e.target.value);
                      setFormData({
                        ...formData,
                        master: sel?.name || e.target.value,
                        masterName: sel?.name || e.target.value,
                        masterId: sel?.id || ''
                      });
                    }}
                    className="w-full px-3 py-1.5 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                  >
                    {mastersList.map(m => (
                      <option key={m.id} value={m.name}>
                        {m.name} ({m.id})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {level === 'sub-brokers' && (
                <div>
                  <label className="block text-slate-400 text-[11px] mb-1 font-medium">
                    Assign Parent Broker
                  </label>
                  <select
                    value={formData.parentBroker || formData.brokerName || (brokersList[0]?.name || '')}
                    onChange={e => {
                      const sel = brokersList.find(b => b.name === e.target.value || b.id === e.target.value);
                      setFormData({
                        ...formData,
                        parentBroker: sel?.name || e.target.value,
                        brokerName: sel?.name || e.target.value,
                        brokerId: sel?.id || ''
                      });
                    }}
                    className="w-full px-3 py-1.5 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                  >
                    {brokersList.map(b => (
                      <option key={b.id} value={b.name}>
                        {b.name} ({b.id})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {level === 'clients' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-400 text-[11px] mb-1 font-medium">
                        Master
                      </label>
                      <select
                        value={formData.master || ''}
                        onChange={e => setFormData({ ...formData, master: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                      >
                        {mastersList.map(m => (
                          <option key={m.id} value={m.name}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-400 text-[11px] mb-1 font-medium">
                        Broker
                      </label>
                      <select
                        value={formData.broker || ''}
                        onChange={e => {
                          const sel = brokersList.find(b => b.name === e.target.value || b.id === e.target.value);
                          setFormData({ ...formData, broker: sel?.name || e.target.value, brokerId: sel?.id || '' });
                        }}
                        className="w-full px-2.5 py-1.5 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                      >
                        {brokersList.map(b => (
                          <option key={b.id} value={b.name}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-slate-400 text-[11px] mb-1 font-medium">
                      Assigned Sub-Broker
                    </label>
                    <select
                      value={formData.subBrokerId || formData.subBroker || ''}
                      onChange={e => {
                        const sel = subBrokersList.find(sb => sb.id === e.target.value || sb.name === e.target.value);
                        setFormData({
                          ...formData,
                          subBrokerId: sel?.id || e.target.value,
                          subBroker: sel?.name || e.target.value
                        });
                      }}
                      className="w-full px-2.5 py-1.5 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                    >
                      {subBrokersList.map(sb => (
                        <option key={sb.id} value={sb.id}>
                          {sb.name} ({sb.id})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-400 text-[11px] mb-1 font-medium">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="name@firm.com"
                    value={formData.email || ''}
                    onChange={e => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3 py-1.5 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 text-[11px] mb-1 font-medium">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    placeholder="+91 98000 00000"
                    value={formData.phone || ''}
                    onChange={e => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-3 py-1.5 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-400 text-[11px] mb-1 font-medium">
                  Initial Password
                </label>
                <input
                  type="password"
                  placeholder="Password@123 (Default)"
                  value={formData.password || ''}
                  onChange={e => setFormData({ ...formData, password: e.target.value })}
                  className="w-full px-3 py-1.5 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-400 text-[11px] mb-1 font-medium">
                    Status
                  </label>
                  <select
                    value={formData.status || 'ACTIVE'}
                    onChange={e => setFormData({ ...formData, status: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                    <option value="SUSPENDED">SUSPENDED</option>
                  </select>
                </div>
                {level === 'clients' ? (
                  <div>
                    <label className="block text-slate-400 text-[11px] mb-1 font-medium">
                      Initial Balance
                    </label>
                    <input
                      type="text"
                      placeholder="$10,000"
                      value={formData.balance || '$10,000'}
                      onChange={e => setFormData({ ...formData, balance: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-slate-400 text-[11px] mb-1 font-medium">
                      Initial Commission Split
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. ₹50,000 or $5,000"
                      value={formData.commission || ''}
                      onChange={e => setFormData({ ...formData, commission: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#142340]">
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  className="px-3.5 py-1.5 rounded-lg bg-[#14213d] hover:bg-[#1a2c52] text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT MODAL */}
      {modalType === 'edit' && selectedEntity && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-[#0b1426] border border-[#172647] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between p-4 border-b border-[#142340]">
              <h3 className="font-bold text-white text-sm">
                Edit {selectedEntity.id} ({selectedEntity.name})
              </h3>
              <button
                onClick={() => setModalType(null)}
                className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#121f3b] transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-4 space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 text-[11px] mb-1 font-medium">Name</label>
                <input
                  type="text"
                  required
                  value={formData.name || ''}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-1.5 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 text-[11px] mb-1 font-medium">Email</label>
                <input
                  type="email"
                  required
                  value={formData.email || ''}
                  onChange={e => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-3 py-1.5 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 text-[11px] mb-1 font-medium">Phone</label>
                <input
                  type="text"
                  placeholder="+91 98000 00000"
                  value={formData.phone || ''}
                  onChange={e => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full px-3 py-1.5 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 text-[11px] mb-1 font-medium">
                  New Password <span className="text-slate-500 font-normal">(Leave blank to keep unchanged)</span>
                </label>
                <input
                  type="password"
                  placeholder="Enter new password..."
                  value={formData.newPassword || formData.password || ''}
                  onChange={e => setFormData({ ...formData, newPassword: e.target.value, password: e.target.value })}
                  className="w-full px-3 py-1.5 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>

              {(level === 'masters' || level === 'brokers' || level === 'sub-brokers') && (
                <div>
                  <label className="block text-slate-400 text-[11px] mb-1 font-medium">
                    Commission Share (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={formData.commissionShare !== undefined ? formData.commissionShare : (formData.commission_share !== undefined ? formData.commission_share : 0)}
                    onChange={e => {
                      const val = e.target.value === '' ? '' : parseFloat(e.target.value);
                      setFormData({
                        ...formData,
                        commissionShare: val,
                        commission_share: val,
                        commission: `${val}%`
                      });
                    }}
                    className="w-full px-3 py-1.5 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500 font-mono"
                  />
                </div>
              )}

              {level === 'brokers' && (
                <div>
                  <label className="block text-slate-400 text-[11px] mb-1 font-medium">Parent Master</label>
                  <select
                    value={formData.masterId || formData.master_id || ''}
                    onChange={e => {
                      const m = mastersList.find(item => item.id === e.target.value);
                      setFormData({
                        ...formData,
                        masterId: e.target.value,
                        master_id: e.target.value,
                        masterName: m?.name || formData.masterName,
                        master_name: m?.name || formData.master_name,
                        parentMaster: m?.name || formData.parentMaster
                      });
                    }}
                    className="w-full px-2.5 py-1.5 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                  >
                    <option value="">-- Select Master --</option>
                    {mastersList.map(m => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.id})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {level === 'sub-brokers' && (
                <div>
                  <label className="block text-slate-400 text-[11px] mb-1 font-medium">Parent Broker</label>
                  <select
                    value={formData.brokerId || formData.broker_id || ''}
                    onChange={e => {
                      const b = brokersList.find(item => item.id === e.target.value);
                      setFormData({
                        ...formData,
                        brokerId: e.target.value,
                        broker_id: e.target.value,
                        brokerName: b?.name || formData.brokerName,
                        broker_name: b?.name || formData.broker_name,
                        parentBroker: b?.name || formData.parentBroker
                      });
                    }}
                    className="w-full px-2.5 py-1.5 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                  >
                    <option value="">-- Select Broker --</option>
                    {brokersList.map(b => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.id})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-400 text-[11px] mb-1 font-medium">Status</label>
                  <select
                    value={formData.status || formData.account || 'ACTIVE'}
                    onChange={e =>
                      setFormData({
                        ...formData,
                        status: e.target.value,
                        account: e.target.value
                      })
                    }
                    className="w-full px-2.5 py-1.5 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                    <option value="SUSPENDED">SUSPENDED</option>
                  </select>
                </div>
                {level === 'clients' && (
                  <div>
                    <label className="block text-slate-400 text-[11px] mb-1 font-medium">KYC</label>
                    <select
                      value={formData.kyc || 'APPROVED'}
                      onChange={e => setFormData({ ...formData, kyc: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                    >
                      <option value="APPROVED">APPROVED</option>
                      <option value="PENDING">PENDING</option>
                      <option value="REJECTED">REJECTED</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#142340]">
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  className="px-3.5 py-1.5 rounded-lg bg-[#14213d] hover:bg-[#1a2c52] text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* API / LINK KEY MODAL */}
      {modalType === 'link' && selectedEntity && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-[#0b1426] border border-[#172647] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl p-5 space-y-4 text-xs animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-[#142340]">
              <div className="flex items-center gap-2">
                <LinkIcon size={16} className="text-purple-400" />
                <h3 className="font-bold text-white text-sm">
                  API & Webhook Access: {selectedEntity.name}
                </h3>
              </div>
              <button
                onClick={() => setModalType(null)}
                className="p-1 rounded text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <span className="text-slate-400 text-[11px]">Production API Key</span>
                <div className="flex items-center gap-2 mt-1 bg-[#080e1c] border border-[#152342] rounded-lg px-3 py-2">
                  <code className="text-purple-300 font-mono text-[11px] truncate flex-1">
                    tm_live_sec_{selectedEntity.id.toLowerCase()}_{Math.random().toString(36).substring(2, 10)}
                  </code>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText?.(`tm_live_sec_${selectedEntity.id}`);
                      notify('Copied API Key to clipboard!', 'success');
                    }}
                    className="text-slate-400 hover:text-white"
                    title="Copy"
                  >
                    <Copy size={14} />
                  </button>
                </div>
              </div>

              <div>
                <span className="text-slate-400 text-[11px]">Webhook Endpoint URL</span>
                <div className="flex items-center gap-2 mt-1 bg-[#080e1c] border border-[#152342] rounded-lg px-3 py-2">
                  <code className="text-slate-300 font-mono text-[11px] truncate flex-1">
                    https://api.tradematrix.io/v1/webhooks/{selectedEntity.id.toLowerCase()}
                  </code>
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setModalType(null)}
                className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STATS MODAL */}
      {modalType === 'stats' && selectedEntity && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-[#0b1426] border border-[#172647] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl p-5 space-y-4 text-xs animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-[#142340]">
              <div className="flex items-center gap-2">
                <BarChart2 size={16} className="text-amber-400" />
                <h3 className="font-bold text-white text-sm">
                  Turnover & Performance: {selectedEntity.name}
                </h3>
              </div>
              <button
                onClick={() => setModalType(null)}
                className="p-1 rounded text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-[#080e1c] border border-[#152342]">
                <span className="text-slate-400 text-[10px] uppercase font-bold">Total Turnover</span>
                <div className="text-white font-mono font-bold text-base mt-1">
                  {selectedEntity.turnover || '$10.5M'}
                </div>
                <span className="text-[10px] text-emerald-400 font-medium">↑ +14.2% MoM</span>
              </div>
              <div className="p-3 rounded-xl bg-[#080e1c] border border-[#152342]">
                <span className="text-slate-400 text-[10px] uppercase font-bold">Total Commission</span>
                <div className="text-[#34d399] font-mono font-bold text-base mt-1">
                  {selectedEntity.commission || '$52,000'}
                </div>
                <span className="text-[10px] text-slate-400">Settled T+1</span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#080e1c] border border-[#152342] space-y-2">
              <div className="flex justify-between text-slate-400 text-[11px]">
                <span>Traders Downline Active</span>
                <span className="text-white font-bold">{selectedEntity.clients || 140}</span>
              </div>
              <div className="w-full bg-[#121f3d] h-2 rounded-full overflow-hidden">
                <div className="bg-blue-500 h-full w-[78%]" />
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setModalType(null)}
                className="px-4 py-1.5 rounded-lg bg-[#14213d] hover:bg-[#1a2c52] text-slate-200 font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WALLET FUNDS MODAL (For Clients) */}
      {modalType === 'wallet' && selectedEntity && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-[#0b1426] border border-[#172647] rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl p-5 space-y-4 text-xs animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-[#142340]">
              <div className="flex items-center gap-2">
                <Wallet size={16} className="text-amber-400" />
                <h3 className="font-bold text-white text-sm">
                  Manage Funds: {selectedEntity.name}
                </h3>
              </div>
              <button
                onClick={() => setModalType(null)}
                className="p-1 rounded text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-3 bg-[#080e1c] rounded-xl border border-[#152342] flex justify-between items-center">
              <span className="text-slate-400">Current Balance</span>
              <span className="font-mono text-white font-bold text-sm">{selectedEntity.balance}</span>
            </div>

            <div>
              <label className="block text-slate-400 text-[11px] mb-1 font-medium">Adjustment Amount (₹)</label>
              <input
                type="number"
                placeholder="1000"
                value={formData.amount || '1000'}
                onChange={e => setFormData({ ...formData, amount: e.target.value })}
                className="w-full px-3 py-1.5 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={async () => {
                  const addNum = parseFloat(formData.amount) || 1000;
                  if (addNum <= 0) {
                    notify('Please enter a valid positive deposit amount', 'warning');
                    return;
                  }
                  try {
                    const token = localStorage.getItem('auth_token') || sessionStorage.getItem('auth_token');
                    const res = await fetch('/api/admin/compliance/deposits', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        ...(token ? { Authorization: `Bearer ${token}` } : {})
                      },
                      credentials: 'include',
                      body: JSON.stringify({
                        client_id: selectedEntity.id,
                        client_code: selectedEntity.client_code || selectedEntity.code || selectedEntity.id,
                        client_name: selectedEntity.name,
                        amount: addNum,
                        currency: 'INR',
                        payment_method: 'Admin Manual Deposit',
                        status: 'PENDING',
                        tenant_id: selectedEntity.tenant_id
                      })
                    });

                    if (!res.ok) {
                      const errData = await res.json().catch(() => ({}));
                      throw new Error(errData.error || `HTTP error ${res.status}`);
                    }

                    notify(`Created PENDING deposit request of ₹${addNum.toLocaleString('en-IN')} for ${selectedEntity.name}`, 'success');
                    setModalType(null);
                    if (onRefresh) await onRefresh();
                  } catch (err: any) {
                    notify(`Failed to create deposit request: ${err.message}`, 'warning');
                  }
                }}
                className="py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
              >
                + Deposit Funds
              </button>
              <button
                type="button"
                onClick={async () => {
                  const subNum = parseFloat(formData.amount) || 1000;
                  if (subNum <= 0) {
                    notify('Please enter a valid positive withdrawal amount', 'warning');
                    return;
                  }
                  try {
                    const token = localStorage.getItem('auth_token') || sessionStorage.getItem('auth_token');
                    const res = await fetch('/api/admin/compliance/withdrawals', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        ...(token ? { Authorization: `Bearer ${token}` } : {})
                      },
                      credentials: 'include',
                      body: JSON.stringify({
                        client_id: selectedEntity.id,
                        client_code: selectedEntity.client_code || selectedEntity.code || selectedEntity.id,
                        client_name: selectedEntity.name,
                        amount: subNum,
                        currency: 'INR',
                        bank_name: 'Primary Bank',
                        status: 'PENDING',
                        tenant_id: selectedEntity.tenant_id
                      })
                    });

                    if (!res.ok) {
                      const errData = await res.json().catch(() => ({}));
                      throw new Error(errData.error || `HTTP error ${res.status}`);
                    }

                    notify(`Created PENDING withdrawal request of ₹${subNum.toLocaleString('en-IN')} for ${selectedEntity.name}`, 'info');
                    setModalType(null);
                    if (onRefresh) await onRefresh();
                  } catch (err: any) {
                    notify(`Failed to create withdrawal request: ${err.message}`, 'warning');
                  }
                }}
                className="py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer"
              >
                - Withdraw Funds
              </button>
            </div>
          </div>
        </div>
      )}

      {/* KYC MODAL (For Clients) */}
      {modalType === 'kyc' && selectedEntity && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-[#0b1426] border border-[#172647] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl p-5 space-y-4 text-xs animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-[#142340]">
              <div className="flex items-center gap-2">
                <FileText size={16} className="text-emerald-400" />
                <h3 className="font-bold text-white text-sm">
                  KYC Documents: {selectedEntity.name}
                </h3>
              </div>
              <button
                onClick={() => setModalType(null)}
                className="p-1 rounded text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-2">
              <div className="p-3 bg-[#080e1c] rounded-xl border border-[#152342] flex justify-between items-center">
                <div>
                  <div className="font-semibold text-slate-200">National ID / Passport</div>
                  <div className="text-[10px] text-slate-400">Verified via OCR • Exp: 2028-10</div>
                </div>
                <span className="text-emerald-400 font-bold text-[10px]">VERIFIED</span>
              </div>
              <div className="p-3 bg-[#080e1c] rounded-xl border border-[#152342] flex justify-between items-center">
                <div>
                  <div className="font-semibold text-slate-200">Proof of Address / Bank Statement</div>
                  <div className="text-[10px] text-slate-400">Utility bill submitted</div>
                </div>
                <span className="text-emerald-400 font-bold text-[10px]">VERIFIED</span>
              </div>
            </div>

            <div className="pt-2 flex justify-between items-center">
              <span className="text-slate-400">Current Status: {renderKycBadge(selectedEntity.kyc)}</span>
              <button
                onClick={async () => {
                  const targetStatus = selectedEntity.kyc === 'APPROVED' ? 'PENDING' : 'APPROVED';
                  try {
                    const token = localStorage.getItem('auth_token') || sessionStorage.getItem('auth_token');
                    const res = await fetch(`/api/admin/kyc/${selectedEntity.id}`, {
                      method: 'PATCH',
                      headers: {
                        'Content-Type': 'application/json',
                        ...(token ? { Authorization: `Bearer ${token}` } : {})
                      },
                      credentials: 'include',
                      body: JSON.stringify({
                        status: targetStatus,
                        notes: `Toggled to ${targetStatus} via Admin Hierarchy`
                      })
                    });

                    if (!res.ok) {
                      const errData = await res.json().catch(() => ({}));
                      throw new Error(errData.error || `HTTP error ${res.status}`);
                    }

                    setClientsList(prev =>
                      prev.map(c =>
                        c.id === selectedEntity.id
                          ? { ...c, kyc: targetStatus }
                          : c
                      )
                    );
                    setSelectedEntity((prev: any) => (prev ? { ...prev, kyc: targetStatus } : null));
                    notify(`Updated KYC status for ${selectedEntity.name} to ${targetStatus}`, 'success');
                    setModalType(null);
                    if (onRefresh) await onRefresh();
                  } catch (err: any) {
                    notify(`Failed to update KYC status: ${err.message}`, 'warning');
                  }
                }}
                className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-lg cursor-pointer"
              >
                Toggle Approved/Pending
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RESET PASSWORD MODAL */}
      {modalType === 'reset-password' && selectedEntity && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-[#0b1426] border border-[#172647] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between p-4 border-b border-[#142340]">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400">
                  <Key size={15} />
                </div>
                <div>
                  <h3 className="font-bold text-white text-sm">Reset Password</h3>
                  <p className="text-[11px] text-slate-400">
                    {selectedEntity.name} ({selectedEntity.id})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setModalType(null)}
                className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#121f3b] transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleResetPasswordSubmit} className="p-5 space-y-3.5 text-xs">
              <div className="p-3 rounded-xl bg-[#080e1c] border border-[#152342] text-[11px] text-slate-400">
                The updated password hash will be synced across Admin Portal, Broker OS (User Panel), and Trading Platform via S2S.
              </div>

              <div>
                <label className="block text-slate-400 text-[11px] mb-1 font-medium">New Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Enter new password (min 6 characters)"
                  value={resetPasswordValue}
                  onChange={e => setResetPasswordValue(e.target.value)}
                  className="w-full px-3 py-2 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 text-[11px] mb-1 font-medium">Confirm New Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Re-enter new password"
                  value={resetPasswordConfirm}
                  onChange={e => setResetPasswordConfirm(e.target.value)}
                  className="w-full px-3 py-2 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>

              {resetPasswordError && (
                <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-[11px] flex items-center gap-2">
                  <AlertTriangle size={13} />
                  <span>{resetPasswordError}</span>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#142340]">
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  className="px-3.5 py-1.5 rounded-lg bg-[#14213d] hover:bg-[#1a2c52] text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetPasswordSubmitting}
                  className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {resetPasswordSubmitting ? 'Resetting...' : 'Reset & Sync Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL WITH DOWNLINE REASSIGNMENT NOTICE */}
      {modalType === 'delete' && selectedEntity && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="bg-[#0b1426] border border-rose-500/30 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between p-4 border-b border-[#142340] bg-rose-500/10">
              <div className="flex items-center gap-2 text-rose-400">
                <AlertTriangle size={18} />
                <h3 className="font-bold text-white text-sm">
                  Delete {level === 'masters' ? 'Master' : level === 'brokers' ? 'Broker' : level === 'sub-brokers' ? 'Sub-Broker' : 'Client'} Account
                </h3>
              </div>
              <button
                onClick={() => setModalType(null)}
                className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#121f3b] transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="bg-[#080e1c] border border-[#152342] rounded-xl p-3.5 space-y-2">
                <div className="flex justify-between items-center text-slate-300">
                  <span className="text-slate-400 font-medium">Target Entity:</span>
                  <span className="font-bold text-white font-mono">{selectedEntity.id}</span>
                </div>
                <div className="flex justify-between items-center text-slate-300">
                  <span className="text-slate-400 font-medium">Name:</span>
                  <span className="font-semibold text-slate-200">{selectedEntity.name}</span>
                </div>
                <div className="flex justify-between items-center text-slate-300">
                  <span className="text-slate-400 font-medium">Email:</span>
                  <span className="font-mono text-slate-300">{selectedEntity.email}</span>
                </div>
              </div>

              <div className="p-3 bg-amber-500/10 border border-amber-500/25 rounded-xl text-amber-200 leading-relaxed text-[11px]">
                <strong className="block text-amber-300 font-semibold mb-1">Downline Protection & S2S Sync:</strong>
                {level === 'masters' && 'Deleting this Master will automatically reassign all child brokers and accounts to the Central Master pool. Active sessions will be revoked and S2S deletion dispatched to Trading Platform and User Panel.'}
                {level === 'brokers' && 'Deleting this Broker will automatically reassign all downline sub-brokers to the Central House Broker. Active sessions will be revoked and S2S deletion dispatched to Trading Platform and User Panel.'}
                {level === 'sub-brokers' && 'Deleting this Sub-Broker will automatically reassign all downline clients to the parent default Sub-Broker. Active sessions will be revoked and S2S deletion dispatched to Trading Platform and User Panel.'}
                {level === 'clients' && 'Deleting this Client will remove their account and revoke active login sessions across both Trading Platform and User Panel.'}
              </div>

              {deleteError && (
                <div className="p-2.5 bg-rose-500/10 border border-rose-500/30 rounded-lg text-rose-300 text-xs">
                  {deleteError}
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#142340]">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setModalType(null)}
                  className="px-3.5 py-1.5 rounded-lg bg-[#14213d] hover:bg-[#1a2c52] text-slate-300 font-semibold cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleDeleteEntity}
                  className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isDeleting ? (
                    <span>Deleting & Reassigning...</span>
                  ) : (
                    <>
                      <Trash2 size={13} />
                      <span>Confirm Delete</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ASSIGN / TRANSFER CLIENT HIERARCHY MODAL */}
      {modalType === 'assign-hierarchy' && selectedEntity && (
        <AssignHierarchyModal
          isOpen={true}
          onClose={() => {
            setModalType(null);
            setSelectedEntity(null);
          }}
          client={selectedEntity}
          masters={mastersList}
          brokers={brokersList}
          subBrokers={subBrokersList}
          currentUser={currentUser}
          onSuccess={(updatedClient) => {
            if (updatedClient && selectedEntity) {
              const targetId = selectedEntity.id;
              const normalized = normalizeClient({ ...selectedEntity, ...updatedClient });
              setClientsList(prev => prev.map(c => c.id === targetId ? normalized : c));
              onEntityUpdated?.('clients', normalized);
            }
            setModalType(null);
            setSelectedEntity(null);
          }}
          onNotify={notify}
        />
      )}

      {/* REASSIGN MASTER MODAL */}
      {modalType === 'reassign-master' && selectedEntity && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="bg-[#0b1426] border border-[#172647] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between p-4 border-b border-[#142340]">
              <div className="flex items-center gap-2">
                <Network size={16} className="text-purple-400" />
                <h3 className="font-bold text-white text-sm">
                  Reassign Master — {selectedEntity.name}
                </h3>
              </div>
              <button
                onClick={() => setModalType(null)}
                className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#121f3b] transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleExecuteReassignMaster} className="p-4 space-y-4 text-xs">
              {reassignError && (
                <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-300">
                  {reassignError}
                </div>
              )}

              <div className="p-3 rounded-lg bg-[#070e1b] border border-[#121d33] flex items-center justify-between">
                <div>
                  <div className="text-[10px] text-slate-400">Current Parent Master</div>
                  <div className="font-semibold text-slate-200">
                    {selectedEntity.parentMaster || selectedEntity.masterName || selectedEntity.master_name || selectedEntity.master || 'Unassigned'}
                  </div>
                </div>
                <span className="font-mono text-slate-400 text-[11px]">{selectedEntity.id}</span>
              </div>

              <div>
                <label className="block text-slate-400 text-[11px] mb-1.5 font-medium">
                  Select New Parent Master
                </label>
                <select
                  value={reassignTargetId}
                  onChange={e => setReassignTargetId(e.target.value)}
                  className="w-full px-3 py-2 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                >
                  {mastersList.map(m => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.id})
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3 rounded-lg bg-purple-500/5 border border-purple-500/20 text-slate-300 text-[11px] space-y-1">
                <div className="font-semibold text-purple-400 flex items-center gap-1.5">
                  <Network size={13} />
                  <span>Downline Cascade & S2S Sync Notice</span>
                </div>
                <p className="text-slate-400 text-[10px] leading-relaxed">
                  Moving this Broker will immediately update its master reference in PostgreSQL, cascade the new master to all child sub-brokers and clients, and dispatch S2S UPSERT sync to Trading Platform and User Panel.
                </p>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#142340]">
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  disabled={isReassigning}
                  className="px-3.5 py-1.5 rounded-lg bg-[#14213d] hover:bg-[#1a2c52] text-slate-300 font-semibold cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isReassigning || !reassignTargetId}
                  className="px-4 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-semibold cursor-pointer flex items-center gap-1.5 disabled:opacity-50 shadow-md shadow-purple-600/20"
                >
                  {isReassigning ? (
                    <span>Reassigning...</span>
                  ) : (
                    <>
                      <Check size={13} />
                      <span>Confirm Reassignment</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REASSIGN BROKER MODAL */}
      {modalType === 'reassign-broker' && selectedEntity && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="bg-[#0b1426] border border-[#172647] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between p-4 border-b border-[#142340]">
              <div className="flex items-center gap-2">
                <Network size={16} className="text-purple-400" />
                <h3 className="font-bold text-white text-sm">
                  Reassign Broker — {selectedEntity.name}
                </h3>
              </div>
              <button
                onClick={() => setModalType(null)}
                className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#121f3b] transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleExecuteReassignBroker} className="p-4 space-y-4 text-xs">
              {reassignError && (
                <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-300">
                  {reassignError}
                </div>
              )}

              <div className="p-3 rounded-lg bg-[#070e1b] border border-[#121d33] flex items-center justify-between">
                <div>
                  <div className="text-[10px] text-slate-400">Current Parent Broker</div>
                  <div className="font-semibold text-slate-200">
                    {selectedEntity.parentBroker || selectedEntity.brokerName || selectedEntity.broker_name || 'Unassigned'}
                  </div>
                </div>
                <span className="font-mono text-slate-400 text-[11px]">{selectedEntity.id}</span>
              </div>

              <div>
                <label className="block text-slate-400 text-[11px] mb-1.5 font-medium">
                  Select New Parent Broker
                </label>
                <select
                  value={reassignTargetId}
                  onChange={e => setReassignTargetId(e.target.value)}
                  className="w-full px-3 py-2 bg-[#080e1c] border border-[#152342] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                >
                  {brokersList.map(b => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.id}) {b.master_name ? `under ${b.master_name}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3 rounded-lg bg-purple-500/5 border border-purple-500/20 text-slate-300 text-[11px] space-y-1">
                <div className="font-semibold text-purple-400 flex items-center gap-1.5">
                  <Network size={13} />
                  <span>Downline Cascade & S2S Sync Notice</span>
                </div>
                <p className="text-slate-400 text-[10px] leading-relaxed">
                  Moving this Sub-Broker will update its broker and master reference in PostgreSQL, cascade the new lineage to all child clients, and dispatch S2S UPSERT sync to Trading Platform and User Panel.
                </p>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#142340]">
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  disabled={isReassigning}
                  className="px-3.5 py-1.5 rounded-lg bg-[#14213d] hover:bg-[#1a2c52] text-slate-300 font-semibold cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isReassigning || !reassignTargetId}
                  className="px-4 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-semibold cursor-pointer flex items-center gap-1.5 disabled:opacity-50 shadow-md shadow-purple-600/20"
                >
                  {isReassigning ? (
                    <span>Reassigning...</span>
                  ) : (
                    <>
                      <Check size={13} />
                      <span>Confirm Reassignment</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
