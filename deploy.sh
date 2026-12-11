#!/usr/bin/env bash
# =============================================================================
# Script triển khai 1 lệnh ăn luôn trên VPS Linux (AlmaLinux 8+ / Rocky / Ubuntu)
# Tối ưu cho gói 2 vCPU / 2 GB RAM / 30 GB SSD (Kiến trúc Hybrid):
#   - 5 container trên VPS: Caddy HTTPS + Web + Face Service + MinIO + Redis
#   - SQL Server tách ra Cloud ngoài (Azure SQL Free / Somee)
#
# Cách dùng:
#   Lần đầu:  sudo bash deploy.sh ten-mien-cua-ban.com
#   Cập nhật: git pull && sudo bash deploy.sh
#   Tùy chọn: --seed (seed lại) | --reset-db (xóa & tạo lại DB) | --skip-seed
# =============================================================================

set -Eeuo pipefail

COMPOSE_FILE="docker-compose.vps.yml"
ENV_FILE=".env"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

info()  { echo -e "${CYAN}[INFO]${NC} $*"; }
ok()    { echo -e "${GREEN}[OK]${NC} $*"; }
warn()  { echo -e "${YELLOW}[CẢNH BÁO]${NC} $*"; }
error() { echo -e "${RED}[LỖI]${NC} $*" >&2; }

# -----------------------------------------------------------------------------
# 1. Phân tích tham số & kiểm tra quyền root
# -----------------------------------------------------------------------------
DOMAIN_ARG=""
FORCE_SEED=0
RESET_DB=0
SKIP_SEED=0

for arg in "$@"; do
  case "$arg" in
    --seed)      FORCE_SEED=1 ;;
    --reset-db)  RESET_DB=1 ;;
    --skip-seed) SKIP_SEED=1 ;;
    -h|--help)
      echo "Cách dùng: sudo bash deploy.sh [ten-mien.com] [--seed] [--reset-db] [--skip-seed]"
      exit 0
      ;;
    *)
      if [[ -z "$DOMAIN_ARG" ]]; then
        DOMAIN_ARG="$arg"
      fi
      ;;
  esac
done

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  error "Vui lòng chạy bằng quyền root: sudo bash deploy.sh ${DOMAIN_ARG:-ten-mien.com}"
  exit 1
fi

if [[ ! -f "$COMPOSE_FILE" ]]; then
  error "Không tìm thấy $COMPOSE_FILE. Hãy chạy lệnh này ngay trong thư mục gốc của dự án."
  exit 1
fi

# Chuẩn hóa domain (loại bỏ http://, https://, dấu / ở cuối nếu người dùng lỡ nhập)
normalize_domain() {
  echo "$1" | sed -E 's|^https?://||; s|/.*$||; s/[[:space:]]//g' | tr '[:upper:]' '[:lower:]'
}

get_env_val() {
  local key="$1"
  if [[ -f "$ENV_FILE" ]]; then
    grep -E "^${key}=" "$ENV_FILE" | tail -n 1 | cut -d '=' -f 2- | tr -d '\r' || true
  fi
}

upsert_env_val() {
  local key="$1"
  local val="$2"
  if [[ ! -f "$ENV_FILE" ]]; then
    touch "$ENV_FILE"
  fi
  if grep -qE "^${key}=" "$ENV_FILE"; then
    local escaped
    escaped=$(printf '%s\n' "$val" | sed -e 's/[\/&]/\\&/g')
    sed -i -E "s|^${key}=.*|${key}=${escaped}|" "$ENV_FILE"
  else
    echo "${key}=${val}" >> "$ENV_FILE"
  fi
}

gen_secret() {
  openssl rand -hex 24
}

EXISTING_DOMAIN="$(get_env_val DOMAIN)"
if [[ -n "$DOMAIN_ARG" ]]; then
  DOMAIN="$(normalize_domain "$DOMAIN_ARG")"
elif [[ -n "$EXISTING_DOMAIN" ]]; then
  DOMAIN="$(normalize_domain "$EXISTING_DOMAIN")"
else
  read -rp "Nhập tên miền của bạn (VD: chamcong.example.com): " DOMAIN_INPUT
  DOMAIN="$(normalize_domain "$DOMAIN_INPUT")"
fi

if [[ -z "$DOMAIN" || "$DOMAIN" != *.* ]]; then
  error "Tên miền không hợp lệ: '$DOMAIN'. Ví dụ đúng: chamcong.io.vn"
  exit 1
fi

echo ""
echo "==================================================================="
echo "  TRIỂN KHAI HỆ THỐNG CHẤM CÔNG NHẬN DIỆN KHUÔN MẶT (VPS HYBRID)"
echo "  Domain: https://${DOMAIN}"
echo "==================================================================="
echo ""

# -----------------------------------------------------------------------------
# 2. Preflight Check: Kiểm tra cổng 80/443 & DNS bản ghi A
# -----------------------------------------------------------------------------
info "Bước 1/7: Kiểm tra cổng 80/443 và trỏ DNS..."

check_port_conflict() {
  local port="$1"
  if command -v ss >/dev/null 2>&1; then
    local line
    line="$(ss -tulpn 2>/dev/null | grep -E "[:.]${port}[[:space:]]" | grep -vE 'docker-proxy|caddy' || true)"
    if [[ -n "$line" ]]; then
      error "Cổng ${port} đang bị tiến trình khác chiếm dụng:"
      echo "$line"
      echo ""
      echo "Nếu đó là nginx hoặc apache2, hãy tắt bằng lệnh:"
      echo "  sudo systemctl stop nginx apache2 && sudo systemctl disable nginx apache2"
      exit 1
    fi
  fi
}

check_port_conflict 80
check_port_conflict 443
ok "Cổng 80 và 443 sẵn sàng cho Caddy HTTPS."

VPS_IP="$(curl -4 -fsS --max-time 5 https://api.ipify.org 2>/dev/null || true)"
DNS_IPS="$(getent ahostsv4 "$DOMAIN" 2>/dev/null | awk '{print $1}' | sort -u | tr '\n' ' ' || true)"

if [[ -n "$VPS_IP" ]]; then
  info "IP công khai của VPS: ${VPS_IP}"
  if [[ -z "$DNS_IPS" ]]; then
    warn "Chưa phân giải được bản ghi DNS A cho '${DOMAIN}'."
    warn "Caddy cần DNS trỏ về ${VPS_IP} để tự cấp chứng chỉ HTTPS Let's Encrypt."
  elif ! echo "$DNS_IPS" | grep -qw "$VPS_IP"; then
    warn "DNS của '${DOMAIN}' đang trỏ về: ${DNS_IPS} (khác IP VPS ${VPS_IP})."
    warn "Nếu bạn dùng Cloudflare, hãy tạm tắt mây cam (chuyển sang DNS only) để Caddy cấp SSL."
  else
    ok "DNS bản ghi A của '${DOMAIN}' đã trỏ chính xác về ${VPS_IP}!"
  fi
fi

# -----------------------------------------------------------------------------
# 3. Tự động tạo Swap 3 GB nếu VPS < 4 GB RAM và chưa có Swap
# -----------------------------------------------------------------------------
info "Bước 2/7: Kiểm tra RAM & Swap..."
MEM_TOTAL_MB="$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)"
SWAP_TOTAL_MB="$(awk '/SwapTotal/ {print int($2/1024)}' /proc/meminfo)"
info "RAM vật lý: ${MEM_TOTAL_MB} MB | Swap hiện tại: ${SWAP_TOTAL_MB} MB"

if [[ "$MEM_TOTAL_MB" -lt 3800 && "$SWAP_TOTAL_MB" -lt 2048 ]]; then
  info "Đang tạo tệp Swap 3 GB (/swapfile) để đảm bảo build Vite/Python ổn định..."
  if [[ ! -f /swapfile ]]; then
    # Dùng dd thay vì fallocate để tương thích 100% với XFS trên AlmaLinux 8 / RHEL 8
    dd if=/dev/zero of=/swapfile bs=1M count=3072 status=progress
    chmod 600 /swapfile
    mkswap /swapfile >/dev/null
  fi
  swapon /swapfile || true
  if ! grep -q '^/swapfile ' /etc/fstab; then
    echo '/swapfile none swap sw 0 0' >> /etc/fstab
  fi
  sysctl -w vm.swappiness=20 >/dev/null 2>&1 || true
  ok "Đã kích hoạt Swap 3 GB thành công."
else
  ok "Bộ nhớ RAM/Swap đã đủ."
fi

# -----------------------------------------------------------------------------
# 4. Cài đặt Docker Engine + Compose v2 & mở tường lửa (AlmaLinux/RHEL & Ubuntu)
# -----------------------------------------------------------------------------
info "Bước 3/7: Kiểm tra Docker & Tường lửa..."

install_docker() {
  if command -v dnf >/dev/null 2>&1; then
    info "Phát hiện hệ điều hành họ RHEL/AlmaLinux — đang cài Docker CE qua dnf..."
    dnf remove -y podman buildah runc >/dev/null 2>&1 || true
    dnf install -y -q dnf-utils ca-certificates curl openssl
    dnf config-manager --add-repo https://download.docker.com/linux/centos/docker-ce.repo
    dnf install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
    systemctl enable --now docker
  elif command -v apt-get >/dev/null 2>&1; then
    info "Phát hiện hệ điều hành họ Debian/Ubuntu — đang cài Docker Engine..."
    apt-get update -qq
    apt-get install -y -qq ca-certificates curl gnupg openssl
    curl -fsSL https://get.docker.com | sh
    systemctl enable --now docker
  else
    error "Không nhận diện được trình quản lý gói (dnf/apt-get). Vui lòng cài Docker thủ công rồi chạy lại."
    exit 1
  fi
}

if ! command -v docker >/dev/null 2>&1; then
  install_docker
  ok "Đã cài đặt Docker thành công."
fi

if ! docker compose version >/dev/null 2>&1; then
  info "Đang cài đặt Docker Compose plugin..."
  if command -v dnf >/dev/null 2>&1; then
    dnf install -y docker-compose-plugin
  elif command -v apt-get >/dev/null 2>&1; then
    apt-get update -qq && apt-get install -y -qq docker-compose-plugin
  fi
fi

# Mở cổng 80/443 trên firewalld (AlmaLinux/RHEL) hoặc ufw (Ubuntu)
if command -v firewall-cmd >/dev/null 2>&1 && systemctl is-active --quiet firewalld; then
  firewall-cmd --permanent --add-service=http >/dev/null 2>&1 || true
  firewall-cmd --permanent --add-service=https >/dev/null 2>&1 || true
  firewall-cmd --permanent --add-port=443/udp >/dev/null 2>&1 || true
  firewall-cmd --reload >/dev/null 2>&1 || true
  # Khởi động lại Docker sau khi reload firewalld để giữ nguyên chain iptables của Docker
  systemctl restart docker
  ok "Đã mở cổng 80/443 trên tường lửa firewalld (AlmaLinux)."
elif command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q "Status: active"; then
  ufw allow 22/tcp >/dev/null 2>&1 || true
  ufw allow 80/tcp >/dev/null 2>&1 || true
  ufw allow 443/tcp >/dev/null 2>&1 || true
  ufw allow 443/udp >/dev/null 2>&1 || true
  ok "Đã mở cổng 80/443 trên tường lửa UFW."
fi

# -----------------------------------------------------------------------------
# 5. Khởi tạo / cập nhật file .env chuẩn Production (giữ nguyên khóa cũ)
# -----------------------------------------------------------------------------
info "Bước 4/7: Cấu hình tệp môi trường (.env)..."

ensure_secret_env() {
  local key="$1"
  local current
  current="$(get_env_val "$key")"
  if [[ -z "$current" || ${#current} -lt 32 || "$current" == replace_with* || "$current" == your_* ]]; then
    upsert_env_val "$key" "$(gen_secret)"
  fi
}

upsert_env_val "NODE_ENV" "production"
upsert_env_val "PORT" "5000"
upsert_env_val "DOMAIN" "$DOMAIN"
upsert_env_val "CLIENT_URL" "https://${DOMAIN}"
upsert_env_val "CORS_WHITELIST" "https://${DOMAIN}"
upsert_env_val "DB_DIALECT" "mssql"

# Sinh các khóa bảo mật chuẩn >= 32 ký tự nếu chưa có
ensure_secret_env "JWT_SECRET"
ensure_secret_env "REFRESH_TOKEN_SECRET"
ensure_secret_env "TERMINAL_KEY"
ensure_secret_env "BIOMETRIC_ENCRYPTION_KEY"
ensure_secret_env "QR_SECRET"
ensure_secret_env "FACE_SERVICE_API_KEY"

# MinIO credentials nội bộ
MINIO_USER_CUR="$(get_env_val MINIO_ROOT_USER)"
MINIO_PASS_CUR="$(get_env_val MINIO_ROOT_PASSWORD)"
if [[ -z "$MINIO_USER_CUR" || "$MINIO_USER_CUR" == replace_with* ]]; then
  MINIO_USER_CUR="qlnsadmin"
  upsert_env_val "MINIO_ROOT_USER" "$MINIO_USER_CUR"
fi
if [[ -z "$MINIO_PASS_CUR" || ${#MINIO_PASS_CUR} -lt 16 || "$MINIO_PASS_CUR" == replace_with* ]]; then
  MINIO_PASS_CUR="$(gen_secret)"
  upsert_env_val "MINIO_ROOT_PASSWORD" "$MINIO_PASS_CUR"
fi
upsert_env_val "MINIO_ACCESS_KEY" "$MINIO_USER_CUR"
upsert_env_val "MINIO_SECRET_KEY" "$MINIO_PASS_CUR"
[[ -z "$(get_env_val MINIO_BUCKET_NAME)" ]] && upsert_env_val "MINIO_BUCKET_NAME" "datn-qlns-storage"
[[ -z "$(get_env_val ENABLE_SWAGGER_PROD)" ]] && upsert_env_val "ENABLE_SWAGGER_PROD" "false"
[[ -z "$(get_env_val FACE_MODEL_NAME)" ]] && upsert_env_val "FACE_MODEL_NAME" "buffalo_s"
[[ -z "$(get_env_val FACE_DETECTION_SIZE)" ]] && upsert_env_val "FACE_DETECTION_SIZE" "320"
[[ -z "$(get_env_val FACE_MATCH_THRESHOLD)" ]] && upsert_env_val "FACE_MATCH_THRESHOLD" "0.45"

# Hỏi thông tin Cloud SQL Server nếu chưa được cấu hình
DB_HOST_CUR="$(get_env_val DB_HOST)"
DB_PASS_CUR="$(get_env_val DB_PASSWORD)"

if [[ -z "$DB_HOST_CUR" || "$DB_HOST_CUR" == "sqlserver" || "$DB_HOST_CUR" == "localhost" || "$DB_PASS_CUR" == replace_with* ]]; then
  echo ""
  echo "-------------------------------------------------------------------"
  echo "  NHẬP THÔNG TIN KẾT NỐI CLOUD SQL SERVER (Azure SQL / Somee)"
  echo "  (Xem hướng dẫn tạo miễn phí trong docs/HUONG_DAN_DEPLOY_VPS.md)"
  echo "-------------------------------------------------------------------"
  read -rp "  DB_HOST (VD: ten-server.database.windows.net): " IN_DB_HOST
  read -rp "  DB_PORT [mặc định 1433]: " IN_DB_PORT
  read -rp "  DB_NAME [mặc định DATN_QLNS_ChamCong_FaceRec]: " IN_DB_NAME
  read -rp "  DB_USER (VD: sqladmin): " IN_DB_USER
  read -rsp "  DB_PASSWORD (ẩn khi gõ): " IN_DB_PASS
  echo ""
  read -rp "  Bật mã hóa TLS DB_ENCRYPT? (true cho Azure SQL, false nếu Somee báo lỗi SSL) [true]: " IN_DB_ENCRYPT
  read -rp "  Tin cậy chứng chỉ tự ký DB_TRUST_SERVER_CERTIFICATE? [false]: " IN_DB_TRUST
  read -rp "  GEMINI_API_KEY cho Trợ lý AI (tùy chọn, nhấn Enter để bỏ qua): " IN_GEMINI

  IN_DB_PORT="${IN_DB_PORT:-1433}"
  IN_DB_NAME="${IN_DB_NAME:-DATN_QLNS_ChamCong_FaceRec}"
  IN_DB_ENCRYPT="${IN_DB_ENCRYPT:-true}"
  IN_DB_TRUST="${IN_DB_TRUST:-false}"

  if [[ -z "$IN_DB_HOST" || -z "$IN_DB_USER" || -z "$IN_DB_PASS" ]]; then
    error "DB_HOST, DB_USER và DB_PASSWORD không được để trống!"
    exit 1
  fi

  upsert_env_val "DB_HOST" "$IN_DB_HOST"
  upsert_env_val "DB_PORT" "$IN_DB_PORT"
  upsert_env_val "DB_NAME" "$IN_DB_NAME"
  upsert_env_val "DB_USER" "$IN_DB_USER"
  upsert_env_val "DB_PASSWORD" "$IN_DB_PASS"
  upsert_env_val "DB_ENCRYPT" "$IN_DB_ENCRYPT"
  upsert_env_val "DB_TRUST_SERVER_CERTIFICATE" "$IN_DB_TRUST"
  if [[ -n "$IN_GEMINI" ]]; then
    upsert_env_val "GEMINI_API_KEY" "$IN_GEMINI"
  fi
fi

chmod 600 "$ENV_FILE"
ok "Tệp .env đã sẵn sàng và được bảo vệ (chmod 600)."

# Cấp quyền thư mục uploads cho user node (uid 1000) trong container web
mkdir -p uploads/storage-fallback uploads/attendance-evidence
chown -R 1000:1000 uploads

# Cấp nhãn SELinux cho các tệp bind-mount nếu đang chạy AlmaLinux/RHEL với SELinux Enforcing
if command -v chcon >/dev/null 2>&1 && [[ "$(getenforce 2>/dev/null || true)" == "Enforcing" ]]; then
  chcon -Rt container_file_t Caddyfile uploads docs/schema_3nf_sqlserver.sql >/dev/null 2>&1 || true
  ok "Đã cấu hình nhãn SELinux cho các thư mục mount Docker."
fi

# -----------------------------------------------------------------------------
# 6. Build & khởi động 5 container (redis, minio, face-service, web, caddy)
# -----------------------------------------------------------------------------
info "Bước 5/7: Đang build và khởi động 5 container..."
info "(Lần đầu build Vite + Python và tải model buffalo_s ~159 MB có thể mất 3–6 phút)"

docker compose -f "$COMPOSE_FILE" up -d --build

info "Bước 6/7: Đang chờ dịch vụ web sẵn sàng (/suc-khoe)..."
MAX_WAIT=60
READY=0
for ((i=1; i<=MAX_WAIT; i++)); do
  STATUS="$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose -f "$COMPOSE_FILE" ps -q web)" 2>/dev/null || echo "starting")"
  if [[ "$STATUS" == "healthy" ]]; then
    READY=1
    break
  fi
  sleep 3
done

if [[ "$READY" -ne 1 ]]; then
  warn "Container web chưa báo healthy sau $((MAX_WAIT*3))s. Kiểm tra log gần nhất:"
  docker compose -f "$COMPOSE_FILE" logs --tail=30 web
  exit 1
fi
ok "Container web đã hoạt động ổn định!"

# -----------------------------------------------------------------------------
# 7. Khởi tạo Schema 3NF trên Cloud SQL Server & Seed dữ liệu mẫu demo
# -----------------------------------------------------------------------------
info "Bước 7/7: Kiểm tra & khởi tạo Schema 3NF trên Cloud SQL Server..."

SCHEMA_ARGS=()
if [[ "$RESET_DB" -eq 1 ]]; then
  warn "Cờ --reset-db được bật: sẽ tạo lại toàn bộ bảng 3NF!"
  SCHEMA_ARGS+=("--force")
fi

SCHEMA_OUTPUT="$(docker compose -f "$COMPOSE_FILE" exec -T web node server/utils/khoiTaoSchemaCloud.js "${SCHEMA_ARGS[@]}" 2>&1)"
echo "$SCHEMA_OUTPUT"

NEED_SEED=0
if echo "$SCHEMA_OUTPUT" | grep -q "SCHEMA_INITIALIZED"; then
  NEED_SEED=1
fi
if [[ "$FORCE_SEED" -eq 1 || "$RESET_DB" -eq 1 ]]; then
  NEED_SEED=1
fi
if [[ "$SKIP_SEED" -eq 1 ]]; then
  NEED_SEED=0
fi

if [[ "$NEED_SEED" -eq 1 ]]; then
  DB_NAME_VAL="$(get_env_val DB_NAME)"
  info "Đang nạp dữ liệu mẫu demo vào database '${DB_NAME_VAL}'..."
  docker compose -f "$COMPOSE_FILE" exec -T \
    -e NODE_ENV=development \
    -e SEED_CONFIRM_DB="${DB_NAME_VAL}" \
    web node server/utils/khoiTaoDuLieuMau.js --confirm
  ok "Đã nạp dữ liệu mẫu demo thành công!"

  info "Khởi động lại web để nạp lại cache cấu hình hệ thống mới..."
  docker compose -f "$COMPOSE_FILE" restart web >/dev/null
else
  ok "CSDL đã có sẵn dữ liệu — giữ nguyên không ghi đè."
fi

# -----------------------------------------------------------------------------
# 8. Báo cáo kết quả triển khai
# -----------------------------------------------------------------------------
echo ""
echo "==================================================================="
echo -e "${GREEN}  TRIỂN KHAI HOÀN TẤT THÀNH CÔNG!${NC}"
echo "==================================================================="
echo "  Trang web (HTTPS):   https://${DOMAIN}"
echo "  Kiểm tra sức khỏe:   https://${DOMAIN}/suc-khoe"
echo ""
echo "  Trạng thái các container:"
docker compose -f "$COMPOSE_FILE" ps
echo ""
echo "  Lệnh quản trị nhanh:"
echo "    - Xem log realtime:  docker compose -f ${COMPOSE_FILE} logs -f web face-service"
echo "    - Cập nhật code mới: git pull && sudo bash deploy.sh"
echo "    - Reset dữ liệu mẫu: sudo bash deploy.sh --reset-db"
echo "==================================================================="
