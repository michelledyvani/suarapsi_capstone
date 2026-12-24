export type Role = 'WARGA' | 'PENGURUS' | 'KETUA_RT' | 'KETUA_RW';

export interface User {
  id: string;
  email: string;
  role: Role;
  status: 'PENDING' | 'ACTIVE' | 'ERASED';
  rtId: string | null;
  fullName: string;
  block: string | null;
  houseCode: string | null;
}

export const ROLE_LABEL: Record<Role, string> = {
  WARGA: 'Warga',
  PENGURUS: 'Pengurus RT',
  KETUA_RT: 'Ketua RT',
  KETUA_RW: 'Ketua RW',
};
