export type AuditEntry = {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  diff?: Record<string, unknown> | null;
};

export type UsersPorts = {
  /** Freelance payments and unpaid orders that point at this address. */
  walletPaymentsInFlight: (
    userId: string,
    address: string,
  ) => Promise<{ openPayments: number; unpaidOrders: number }>;
  /** UGC rewards still owed to this person. */
  owedWalletRewards: (userId: string) => Promise<number>;
  isSanctionedAddress: (address: string) => Promise<boolean>;
  notifyPlatformOwners: (subject: string, text: string) => Promise<void>;
  recordAudit: (entry: AuditEntry) => Promise<void>;
};

let ports: UsersPorts | null = null;

export function setUsersPorts(next: UsersPorts): void {
  ports = next;
}

export function usersPorts(): UsersPorts {
  if (!ports) throw new Error("users ports are not configured");
  return ports;
}
