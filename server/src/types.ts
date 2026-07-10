import { Request } from 'express';

export type AccountRole = 'telesales' | 'guide' | 'admin' | 'traffic';

export interface AuthUser {
  id: string;
  name: string;
  phone: string;
  role: AccountRole;
  storeId: string | null;
  platformUserId: string | null;
  active: boolean;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}
