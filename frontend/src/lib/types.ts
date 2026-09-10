/**
 * TypeScript types mirroring FastAPI backend schemas.
 */

// --- Enums ---
export type TableStatusType =
  | "EMPTY"
  | "OCCUPIED_BROWSING"
  | "FOOD_COOKING"
  | "FOOD_SERVED"
  | "AWAITING_PAYMENT"
  | "CASH_VERIFICATION"
  | "PAID";

export type OrderStatusType =
  | "CONFIRMED"
  | "COOKING"
  | "READY"
  | "SERVED"
  | "PAID"
  | "CANCELLED";

export type PaymentMethodType = "ONLINE" | "CASH";
export type PaymentStatusType = "PENDING" | "VERIFIED" | "FAILED";

// --- Dish & Menu ---
export interface NutritionInfo {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export interface DishResponse {
  id: string;
  name: string;
  description: string | null;
  price: string;
  category_id: number;
  is_veg: boolean;
  spice_level: number;
  base_prep_time_min: number;
  is_available: boolean;
  image_url?: string | null;
  nutrition?: NutritionInfo | null;
  dietary_tags?: string[];
  calories?: number | string;
  protein?: number | string;
  carbs?: number | string;
  assets?: Array<{ asset_type: string; file_path: string }>;
}

export interface CategoryWithDishes {
  id: number;
  name: string;
  display_order: number;
  dishes: DishResponse[];
}

export interface MenuResponse {
  categories: CategoryWithDishes[];
}

// --- Customer & Onboarding ---
export interface CustomerOnboardReq {
  name: string;
  phone_number?: string;
  table_id: number;
}

export interface CustomerResponse {
  id: string;
  name: string;
  phone_number: string | null;
  table_id: number;
  created_at: string;
}

// --- Orders ---
export interface OrderItemCreate {
  dish_id: string;
  quantity: number;
  special_notes?: string;
}

export interface OrderCheckoutReq {
  customer_id: string;
  table_id: number;
  items: OrderItemCreate[];
  customer_name?: string;
  customer_phone?: string;
}

export interface OrderAppendReq {
  customer_id: string;
  items: OrderItemCreate[];
}

export interface OrderItemResponse {
  id: string;
  dish_id: string;
  dish_name: string;
  quantity: number;
  unit_price: string;
  subtotal: string;
  special_notes: string | null;
}

export type OrderItemTrack = OrderItemResponse;

export interface OrderResponse {
  id: string;
  order_id?: string;
  customer_id: string;
  table_id: number;
  status: OrderStatusType;
  approval_status?: "PENDING" | "APPROVED" | "AUTO" | "REJECTED" | string;
  reject_reason?: string | null;
  total_amount: string;
  ai_predicted_eta_min: number | null;
  claim_code?: string | null;
  sub_table_tab?: string | null;
  token_number?: number | null;
  token_display?: string | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  approval_time_left_sec?: number | null;
  items: OrderItemResponse[];
  created_at: string;
}

export interface OrderTrackResponse {
  id: string;
  order_id?: string;
  status: OrderStatusType;
  approval_status?: "PENDING" | "APPROVED" | "AUTO" | "REJECTED" | string;
  reject_reason?: string | null;
  table_id: number;
  ai_predicted_eta_min: number | null;
  total_amount: string;
  claim_code?: string | null;
  sub_table_tab?: string | null;
  token_number?: number | null;
  token_display?: string | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  approval_time_left_sec?: number | null;
  cooking_started_at?: string | null;
  ready_at?: string | null;
  served_at?: string | null;
  created_at: string;
  items: OrderItemResponse[];
}

// --- Recommendations ---
export interface RecommendationItem {
  id: string;
  name: string;
  price: string;
  is_veg: boolean;
  confidence: number;
}

export interface RecommendationsRes {
  source_dish_id: string;
  recommendations: RecommendationItem[];
}

// --- Payment ---
export interface PaymentIntentReq {
  order_id: string;
}

export interface PaymentIntentRes {
  client_secret: string;
  payment_intent_id: string;
}

export interface CashRequestReq {
  order_id: string;
  customer_id: string;
}

export interface CashRequestRes {
  status: string;
  message: string;
}

// --- Review ---
export interface ReviewCreateReq {
  order_id: string;
  customer_id: string;
  table_id: number;
  rating: number;
  comment?: string;
}

// --- Admin ---
export interface AdminLoginReq {
  username: string;
  password: string;
}

export interface AdminLoginRes {
  access_token: string;
  token_type: string;
  admin_name: string;
  role: string;
  tenant_id?: string | null;
  tenant_slug?: string | null;
  tenant_name?: string | null;
}

export interface TableStatus {
  table_id: number;
  status: TableStatusType;
  capacity: number;
  is_occupied: boolean;
  customer_name: string | null;
  current_order_id: string | null;
}

export interface FloorPlanResponse {
  tables: TableStatus[];
}

// --- Sub-Table Tab Session (for Floor Plan multi-diner breakdown) ---
export interface SubTableTabSession {
  customer_id: string;
  name: string;
  phone?: string | null;
  sub_table_tab: string;
  token_number: number | null;
  token_display: string | null;
  order_id: string | null;
  order_status: string;
  approval_status: string;
  total_amount: number;
  payment_status: "PAID" | "PENDING";
}

export interface FloorPlanTable {
  id: number;
  label: string;
  table_name?: string | null;
  capacity: number;
  is_occupied: boolean;
  status: string;
  current_customer_name: string | null;
  qr_version: number;
  qr_token: string;
  active_sessions_count: number;
  active_sessions: Array<{ customer_id: string; name: string; status: string }>;
  sub_tables: SubTableTabSession[];
  running_total: number;
  occupied_since: string | null;
  seated_duration_min: number;
}

// --- Pending Approval Order (for Kitchen Waiter Eye Gate) ---
export interface PendingApprovalOrder {
  id: string;
  customer_id: string;
  table_id: number;
  status: string;
  approval_status: string;
  total_amount: string;
  sub_table_tab?: string | null;
  token_number?: number | null;
  token_display?: string | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  approval_time_left_sec?: number | null;
  items: OrderItemResponse[];
  created_at: string;
}

export interface CrowdStatusResponse {
  active_orders_count: number;
  avg_wait_time_min: number;
  rush_mode_active: boolean;
  rush_buffer_min: number;
  orders_paused: boolean;
  pause_remaining_sec: number;
}

export interface RushModeReq {
  enabled: boolean;
  buffer_min?: number;
}

export interface PauseOrdersReq {
  duration_min: number;
}

export interface VerifyCashReq {
  order_id: string;
}

export interface DishCreateUpdateReq {
  name?: string;
  description?: string | null;
  price?: number;
  category_id?: number;
  base_prep_time_min?: number;
  ingredients_text?: string | null;
  is_veg?: boolean;
  spice_level?: number;
  is_available?: boolean;
}

// --- WebSocket Event Types ---
export interface WSEvent {
  event: string;
  channel?: string;
  [key: string]: unknown;
}
