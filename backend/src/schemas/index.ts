import { z } from 'zod';

// ─── Auth ────────────────────────────────────────────────────────────────────

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(10, 'Refresh token is required'),
});

export const logoutSchema = z.object({
  refreshToken: z.string().optional(),
});

export const registerStoreSchema = z.object({
  storeName: z.string().min(2, 'Store name must be at least 2 characters').max(100),
  ownerName: z.string().min(2, 'Owner name must be at least 2 characters').max(100),
  email: z.string().email('Please enter a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(100)
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  phone: z
    .string()
    .regex(/^\+?[0-9\s\-()]{7,15}$/, 'Invalid phone number format')
    .optional(),
  address: z.string().max(300).optional(),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(6),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters')
      .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
      .regex(/[0-9]/, 'Password must contain at least one number'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

// ─── Products ────────────────────────────────────────────────────────────────

export const createProductSchema = z.object({
  name: z.string().min(2, 'Product name must be at least 2 characters').max(200),
  sku: z
    .string()
    .min(2, 'SKU must be at least 2 characters')
    .max(50)
    .regex(/^[A-Za-z0-9\-_]+$/, 'SKU can only contain letters, numbers, hyphens, and underscores'),
  barcode: z.string().min(2, 'Barcode must be at least 2 characters').max(100),
  category: z.string().min(1).max(100).default('General'),
  description: z.string().max(1000).optional(),
  sellingPrice: z.number().positive('Selling price must be greater than 0'),
  currentCostPrice: z.number().nonnegative('Cost price cannot be negative'),
  initialStock: z.number().int().nonnegative('Initial stock cannot be negative').default(0),
  lowStockThreshold: z.number().int().positive('Low stock threshold must be at least 1').default(5),
});

export const updateProductSchema = z.object({
  name: z.string().min(2).max(200).optional(),
  category: z.string().min(1).max(100).optional(),
  description: z.string().max(1000).optional(),
  sellingPrice: z.number().positive().optional(),
  currentCostPrice: z.number().nonnegative().optional(),
  lowStockThreshold: z.number().int().positive().optional(),
  isActive: z.boolean().optional(),
});

export const adjustStockSchema = z.object({
  quantityDelta: z
    .number()
    .int('Quantity must be a whole number')
    .refine((val) => val !== 0, 'Quantity delta cannot be zero'),
  movementType: z.enum(['PURCHASE', 'DAMAGE', 'RETURN', 'ADJUSTMENT'], {
    errorMap: () => ({
      message: 'Movement type must be one of: PURCHASE, DAMAGE, RETURN, ADJUSTMENT',
    }),
  }),
  unitCost: z.number().nonnegative('Unit cost cannot be negative').optional(),
  notes: z.string().max(500).optional(),
  referenceId: z.string().optional(),
});

export const bulkProductItemSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(200),
  sku: z.string().min(2, 'SKU must be at least 2 characters').max(50),
  barcode: z.string().min(2, 'Barcode must be at least 2 characters').max(100),
  category: z.string().min(1).max(100).default('General'),
  description: z.string().max(500).optional(),
  sellingPrice: z.number().positive('Selling price must be positive'),
  currentCostPrice: z.number().nonnegative('Cost price cannot be negative').default(0),
  initialStock: z.number().int().nonnegative('Stock cannot be negative').default(0),
  lowStockThreshold: z.number().int().positive().default(5),
});

export const bulkImportSchema = z.object({
  products: z.array(bulkProductItemSchema).min(1, 'At least one product is required').max(500, 'Max 500 products per batch'),
});

export const renameCategorySchema = z.object({
  fromCategory: z.string().trim().min(1, 'Source category is required').max(100),
  toCategory: z.string().trim().min(1, 'Target category is required').max(100),
});

// ─── Orders / Checkout ───────────────────────────────────────────────────────

export const checkoutItemSchema = z.object({
  productId: z.string().uuid('Invalid product ID'),
  quantity: z.number().int().positive('Quantity must be at least 1'),
  lineDiscount: z.number().nonnegative('Discount cannot be negative').default(0),
});

export const paymentItemSchema = z.object({
  paymentMethod: z.enum(['CASH', 'TELEBIRR', 'CBE_BIRR', 'MPESA', 'CARD', 'STORE_CREDIT'], {
    errorMap: () => ({
      message: 'Invalid payment method',
    }),
  }),
  amount: z.number().positive('Payment amount must be greater than 0'),
  tendered: z.number().nonnegative().default(0),
  changeGiven: z.number().nonnegative().default(0),
  referenceCode: z.string().max(100).optional(),
});

export const checkoutSchema = z.object({
  items: z.array(checkoutItemSchema).min(1, 'Cart cannot be empty'),
  discountAmount: z.number().nonnegative('Discount cannot be negative').default(0),
  taxAmount: z.number().nonnegative('Tax cannot be negative').default(0),
  payments: z.array(paymentItemSchema).min(1, 'At least one payment method is required'),
  notes: z.string().max(500).optional(),
});

export const voidOrderSchema = z.object({
  reason: z.string().min(3, 'A reason for voiding this order is required').max(300),
  managerPin: z.string().optional(),
});

// ─── Staff ───────────────────────────────────────────────────────────────────

const optionalPhoneSchema = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val === '' ? undefined : val))
  .refine((val) => !val || /^\+?[0-9\s\-()]{7,15}$/.test(val), 'Invalid phone number format');

export const createStaffSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().toLowerCase().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
  role: z.enum(['STORE_ADMIN', 'CASHIER'], {
    errorMap: () => ({ message: 'Role must be STORE_ADMIN or CASHIER' }),
  }),
  phone: optionalPhoneSchema,
});

export const updateStaffSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100).optional(),
  phone: optionalPhoneSchema,
  role: z
    .enum(['STORE_ADMIN', 'CASHIER'], {
      errorMap: () => ({ message: 'Role must be STORE_ADMIN or CASHIER' }),
    })
    .optional(),
  password: z
    .string()
    .optional()
    .transform((val) => (val === '' ? undefined : val))
    .refine((val) => !val || val.length >= 6, 'Password must be at least 6 characters'),
  isActive: z.boolean().optional(),
});

// ─── Super Admin ─────────────────────────────────────────────────────────────

export const activateTenantSchema = z.object({
  days: z.number().int().positive().optional(),
  subscriptionMonths: z.number().int().positive().optional(),
  notes: z.string().max(500).optional(),
  paymentReference: z.string().trim().max(100).optional(),
  paymentMethod: z.enum(['CASH', 'TELEBIRR', 'CBE_BIRR', 'MPESA', 'CARD', 'STORE_CREDIT']).optional().default('TELEBIRR'),
  amountPaid: z.number().positive('Payment amount must be greater than 0').optional(),
});

export const toggleTenantStatusSchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

// ─── Query Param Schemas ──────────────────────────────────────────────────────

export const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(200).default(50),
});

export const dateRangeSchema = z.object({
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  days: z.coerce.number().int().positive().max(365).default(30),
});

// ─── Inferred Types ───────────────────────────────────────────────────────────

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterStoreInput = z.infer<typeof registerStoreSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type AdjustStockInput = z.infer<typeof adjustStockSchema>;
export type BulkImportInput = z.infer<typeof bulkImportSchema>;
export type RenameCategoryInput = z.infer<typeof renameCategorySchema>;
export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type VoidOrderInput = z.infer<typeof voidOrderSchema>;
export type CreateStaffInput = z.infer<typeof createStaffSchema>;
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;
export type ActivateTenantInput = z.infer<typeof activateTenantSchema>;
export type ToggleTenantStatusInput = z.infer<typeof toggleTenantStatusSchema>;

