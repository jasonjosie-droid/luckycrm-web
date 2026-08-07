// Timeframe v2 · Phase B · re-export shim.
// Đổi tên component: TimeframePillW1 → TimeframeControl (PLAN §5 bước 5).
// GIỮ file này làm re-export để 12 consumer khác (analytics-hub tabs +
// TimeframePillShared + strategy-matrix) không phải sửa import ngay Phase B.
// Phase C sẽ đổi import 12 consumer sang TimeframeControl trực tiếp và xoá
// file này.

export { default } from './TimeframeControl';
