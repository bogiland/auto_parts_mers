#!/usr/bin/env bash
# П31: Lighthouse на телефоне (мобильный профиль по умолчанию: 4× CPU, медленный 4G) — главная, категория, карточка.
#   bash qa/p31-lh.sh <метка> [base] [прогонов]
# LH_FLAGS="--disable-gpu" — без программного GPU headless-Chrome (на этом стенде он растрирует кадр 0,1–0,3 с и
# Lighthouse засчитывает это ×4 как «задержку отрисовки»). Мерить «до» и «после» в одном режиме.
# Сводки кладутся в docs/p31/lh/<метка>-<страница>-<n>.summary.json, полный отчёт не хранится (в нём телефоны магазина).
set -u
LABEL=${1:?метка}; BASE=${2:-http://localhost:3010}; RUNS=${3:-3}
OUT=../docs/p31/lh; mkdir -p "$OUT"
PAGES="ru ru/catalog/legkovye/tormoznye-diski ru/products/antifriz-mercedes-benz-e-klass-w212-2013-7"
for p in $PAGES; do
  n=$(echo "$p" | tr '/' '_')
  for i in $(seq 1 "$RUNS"); do
    tmp=$(mktemp -d)/r.json
    timeout 300 npx --yes lighthouse@12 "$BASE/$p" --quiet --chrome-flags="--headless=new ${LH_FLAGS:-}" --only-categories=performance --form-factor=mobile --output=json --output-path="$tmp" > /dev/null 2>&1
    node -e '
const fs=require("fs");const r=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));const a=r.audits;
const lcp=a["largest-contentful-paint-element"];const item=lcp?.details?.items?.[0]?.items?.[0];
const phases=(lcp?.details?.items?.[1]?.items??[]).map(x=>({phase:x.phase,ms:Math.round(x.timing)}));
const net=(a["network-requests"]?.details?.items??[]);const sum=(f)=>Math.round(net.filter(f).reduce((s,x)=>s+(x.transferSize||0),0)/1024);
const s={url:r.finalDisplayedUrl,perf:Math.round(r.categories.performance.score*100),LCP:a["largest-contentful-paint"].displayValue,FCP:a["first-contentful-paint"].displayValue,TBT:a["total-blocking-time"].displayValue,CLS:a["cumulative-layout-shift"].displayValue,lcpElement:item?.node?.selector??null,phases,kb:{total:sum(()=>true),img:sum(x=>x.resourceType==="Image"),js:sum(x=>x.resourceType==="Script")}};
fs.writeFileSync(process.argv[2],JSON.stringify(s,null,1));console.log(process.argv[3],s.perf,"LCP",s.LCP,"FCP",s.FCP,"TBT",s.TBT,"CLS",s.CLS,"img",s.kb.img+"KB","js",s.kb.js+"KB","total",s.kb.total+"KB",JSON.stringify(phases))' "$tmp" "$OUT/$LABEL-$n-$i.summary.json" "$p#$i"
  done
done
