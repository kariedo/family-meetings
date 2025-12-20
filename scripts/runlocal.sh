#!/bin/bash
# Script to manage local development server (npm run dev)
# Usage: ./scripts/runlocal.sh [start|stop|restart|status|logs]

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
PID_FILE="$PROJECT_DIR/.dev-server.pid"
LOG_FILE="$PROJECT_DIR/.dev-server.log"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[OK]${NC} $1"
}

print_error() {
    echo -e "${RED}[FAIL]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

# Check if server is running
is_running() {
    if [ -f "$PID_FILE" ]; then
        PID=$(cat "$PID_FILE")
        if ps -p "$PID" > /dev/null 2>&1; then
            return 0
        else
            # PID file exists but process is not running
            rm -f "$PID_FILE"
            return 1
        fi
    fi
    return 1
}

# Get server PID
get_pid() {
    if [ -f "$PID_FILE" ]; then
        cat "$PID_FILE"
    fi
}

# Start the server
start_server() {
    if is_running; then
        print_warning "Server is already running (PID: $(get_pid))"
        print_info "Use './scripts/runlocal.sh stop' to stop it first"
        return 1
    fi

    print_info "Starting development server..."

    cd "$PROJECT_DIR"

    # Start server in background and redirect output to log file
    nohup npm run dev > "$LOG_FILE" 2>&1 &
    SERVER_PID=$!

    # Save PID to file
    echo "$SERVER_PID" > "$PID_FILE"

    print_success "Server started (PID: $SERVER_PID)"
    print_info "Log file: $LOG_FILE"

    # Wait a moment and check if server is still running
    sleep 2
    if is_running; then
        print_success "Server is running on http://localhost:8787"
        print_info "Use './scripts/runlocal.sh logs' to view logs"
    else
        print_error "Server failed to start. Check logs:"
        tail -n 20 "$LOG_FILE"
        rm -f "$PID_FILE"
        return 1
    fi
}

# Stop the server
stop_server() {
    if ! is_running; then
        print_warning "Server is not running"
        return 1
    fi

    PID=$(get_pid)
    print_info "Stopping development server (PID: $PID)..."

    # Try graceful shutdown first
    kill "$PID" 2>/dev/null || true

    # Wait up to 5 seconds for graceful shutdown
    for i in {1..5}; do
        if ! ps -p "$PID" > /dev/null 2>&1; then
            break
        fi
        sleep 1
    done

    # Force kill if still running
    if ps -p "$PID" > /dev/null 2>&1; then
        print_warning "Forcing shutdown..."
        kill -9 "$PID" 2>/dev/null || true
    fi

    rm -f "$PID_FILE"
    print_success "Server stopped"
}

# Show server status
show_status() {
    if is_running; then
        PID=$(get_pid)
        print_success "Server is running (PID: $PID)"
        print_info "URL: http://localhost:8787"
        print_info "Log file: $LOG_FILE"

        # Show memory usage
        if command -v ps > /dev/null; then
            MEM=$(ps -o rss= -p "$PID" 2>/dev/null | awk '{print $1/1024 " MB"}')
            print_info "Memory usage: $MEM"
        fi

        # Show uptime
        if command -v ps > /dev/null; then
            UPTIME=$(ps -o etime= -p "$PID" 2>/dev/null | xargs)
            print_info "Uptime: $UPTIME"
        fi
    else
        print_warning "Server is not running"
        return 1
    fi
}

# Show logs
show_logs() {
    if [ ! -f "$LOG_FILE" ]; then
        print_error "Log file not found: $LOG_FILE"
        return 1
    fi

    LINES="${1:-50}"

    if is_running; then
        print_info "Showing last $LINES lines (server is running):"
        print_info "Press Ctrl+C to stop following logs"
        echo ""
        tail -n "$LINES" -f "$LOG_FILE"
    else
        print_info "Showing last $LINES lines (server is stopped):"
        echo ""
        tail -n "$LINES" "$LOG_FILE"
    fi
}

# Restart server
restart_server() {
    print_info "Restarting development server..."
    stop_server || true
    sleep 1
    start_server
}

# Show usage
show_usage() {
    cat << EOF
Usage: ./scripts/runlocal.sh [command] [options]

Commands:
  start         Start the development server
  stop          Stop the development server
  restart       Restart the development server
  status        Show server status
  logs [n]      Show last n lines of logs (default: 50)
                If server is running, follows logs in real-time

Examples:
  ./scripts/runlocal.sh start
  ./scripts/runlocal.sh logs 100
  ./scripts/runlocal.sh restart

Server URL: http://localhost:8787
PID file:   $PID_FILE
Log file:   $LOG_FILE
EOF
}

# Main script logic
case "${1:-}" in
    start)
        start_server
        ;;
    stop)
        stop_server
        ;;
    restart)
        restart_server
        ;;
    status)
        show_status
        ;;
    logs)
        show_logs "${2:-50}"
        ;;
    "")
        show_usage
        ;;
    *)
        print_error "Unknown command: $1"
        echo ""
        show_usage
        exit 1
        ;;
esac