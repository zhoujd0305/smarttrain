#!/bin/bash

TOKEN="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6ImNlMTcxNzI0LTk2OTItNGUzZC1hOTIwLTE5M2MxMmZjMzkwYiIsImVtYWlsIjoiYWRtaW5AbmV3YnVuZDMxLmNvbSIsIm5hbWUiOiLns7vnu5_nrqHnkIblkZgiLCJyb2xlIjoiRU5URVJQUklTRV9BRE1JTiIsImlhdCI6MTc4NDYwMzA1NiwiZXhwIjoxNzg1MjA3ODU2fQ.8-C-GrKd9C4qujs91nCbe4Sp19z_vn65X55YcurtIDo"
BASE_URL="https://localhost:8921/api/site-analysis-reports"

echo "=== 测试AI生成报告功能 ==="
echo ""

# 1. 创建新报告
echo "1. 创建新报告..."
START_DATE=$(date -u -d '7 days ago' +%Y-%m-%dT%H:%M:%S.000Z)
END_DATE=$(date -u +%Y-%m-%dT%H:%M:%S.000Z)

RESPONSE=$(curl -sk -X POST "$BASE_URL" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"reportType\": \"weekly\",
    \"startDate\": \"$START_DATE\",
    \"endDate\": \"$END_DATE\"
  }")

echo "$RESPONSE" | jq '.'
REPORT_ID=$(echo "$RESPONSE" | jq -r '.data.id')

if [ -z "$REPORT_ID" ] || [ "$REPORT_ID" = "null" ]; then
  echo "❌ 创建报告失败"
  exit 1
fi

echo ""
echo "✅ 报告已创建，ID: $REPORT_ID"
echo ""

# 2. 轮询检查报告状态（最多等待3分钟）
echo "2. 等待AI生成报告..."
MAX_ATTEMPTS=60
ATTEMPT=0

while [ $ATTEMPT -lt $MAX_ATTEMPTS ]; do
  ATTEMPT=$((ATTEMPT + 1))
  sleep 3

  STATUS_RESPONSE=$(curl -sk -X GET "$BASE_URL/$REPORT_ID/status" \
    -H "Authorization: Bearer $TOKEN")

  STATUS=$(echo "$STATUS_RESPONSE" | jq -r '.data.status')
  IS_COMPLETED=$(echo "$STATUS_RESPONSE" | jq -r '.data.isCompleted')
  IS_FAILED=$(echo "$STATUS_RESPONSE" | jq -r '.data.isFailed')

  echo "  尝试 $ATTEMPT/$MAX_ATTEMPTS - 状态: $STATUS"

  if [ "$IS_COMPLETED" = "true" ]; then
    echo ""
    echo "✅ 报告生成成功！"
    break
  fi

  if [ "$IS_FAILED" = "true" ]; then
    echo ""
    echo "❌ 报告生成失败"
    echo ""
    echo "详细信息:"
    curl -sk -X GET "$BASE_URL/$REPORT_ID" \
      -H "Authorization: Bearer $TOKEN" | jq '.data.errorMessage'
    exit 1
  fi
done

if [ $ATTEMPT -eq $MAX_ATTEMPTS ]; then
  echo ""
  echo "❌ 超时：报告生成时间过长"
  exit 1
fi

# 3. 获取报告详情
echo ""
echo "3. 获取报告详情..."
REPORT_DETAIL=$(curl -sk -X GET "$BASE_URL/$REPORT_ID" \
  -H "Authorization: Bearer $TOKEN")

echo ""
echo "报告标题: $(echo "$REPORT_DETAIL" | jq -r '.data.title')"
echo "报告类型: $(echo "$REPORT_DETAIL" | jq -r '.data.reportType')"
echo "AI响应时间: $(echo "$REPORT_DETAIL" | jq -r '.data.aiResponseTime')ms"
echo "报告内容长度: $(echo "$REPORT_DETAIL" | jq -r '.data.reportContent | length') 字符"
echo ""

# 4. 显示报告摘要
echo "4. 报告摘要（前500字符）:"
echo "----------------------------------------"
echo "$REPORT_DETAIL" | jq -r '.data.reportContent' | head -c 500
echo ""
echo "----------------------------------------"
echo ""

# 5. 测试下载报告
echo "5. 测试下载报告..."
curl -sk -X GET "$BASE_URL/$REPORT_ID/download" \
  -H "Authorization: Bearer $TOKEN" -o /tmp/test-report.md

if [ -f /tmp/test-report.md ]; then
  echo "✅ Markdown报告已下载到 /tmp/test-report.md"
  echo "文件大小: $(ls -lh /tmp/test-report.md | awk '{print $5}')"
else
  echo "❌ 下载Markdown报告失败"
fi

echo ""
echo "=== 测试完成 ==="
