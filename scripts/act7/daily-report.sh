#!/usr/bin/env bash
# Starter reporting script (uses relative paths)
report_file="reports/report-$(date +%Y%m%d-%H%M%S).txt"
{
    echo "--- Daily System Report ---"
    echo "Generated: $(date)"
    echo "Hostname:  $(hostname)"
    echo "Uptime:    $(uptime -p)"
    echo ""
    echo "Tracked Servers:"
    cat data/servers.txt
} > "$report_file"
echo "Report saved to $report_file"
