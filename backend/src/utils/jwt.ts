import crypto from 'crypto';
import jwt, { SignOptions } from 'jsonwebtoken';

const JWT_SECRET =
  process.env.JWT_SECRET || 'ethio-retail-pos-jwt-super-secret-key-2026-production';
const JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET || `${JWT_SECRET}_refresh_key`;

const ACCESS_EXPIRES_IN = process.env.JWT_ACCESS_EXPIRES_IN || '15m';
const REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '7d';

export interface TokenPayload {
  id: string;
  email: string;
  role: 'SUPER_ADMIN' | 'STORE_ADMIN' | 'CASHIER';
  storeId?: string | null;
  name: string;
  type?: 'access' | 'refresh';
  jti?: string;
  exp?: number;
}

export const signAccessToken = (
  payload: Omit<TokenPayload, 'type' | 'jti' | 'exp'>,
  expiresIn: string = ACCESS_EXPIRES_IN,
): string => {
  const jti = crypto.randomUUID();
  return jwt.sign({ ...payload, type: 'access', jti }, JWT_SECRET, {
    expiresIn,
  } as SignOptions);
};

export const signRefreshToken = (
  payload: Omit<TokenPayload, 'type' | 'jti' | 'exp'>,
  expiresIn: string = REFRESH_EXPIRES_IN,
): string => {
  const jti = crypto.randomUUID();
  return jwt.sign({ ...payload, type: 'refresh', jti }, JWT_REFRESH_SECRET, {
    expiresIn,
  } as SignOptions);
};

export const verifyAccessToken = (token: string): TokenPayload => {
  const decoded = jwt.verify(token, JWT_SECRET) as TokenPayload;
  if (decoded.type && decoded.type !== 'access') {
    throw new Error('Invalid token type');
  }
  return decoded;
};

export const verifyRefreshToken = (token: string): TokenPayload => {
  const decoded = jwt.verify(token, JWT_REFRESH_SECRET) as TokenPayload;
  if (decoded.type !== 'refresh') {
    throw new Error('Invalid refresh token');
  }
  return decoded;
};

// Backward-compatible aliases
export const signToken = signAccessToken;
export const verifyToken = verifyAccessToken;
