"""Extract KRW annual statements from DartLab scan/finance.parquet by corporation and stock code."""
import pyarrow.parquet as pq,pyarrow.compute as pc,sys,json,collections,pathlib
krx=json.load(open("app/krx.json"))
ids="Revenue dart_OperatingIncomeLoss CashAndCashEquivalents PropertyPlantAndEquipment Assets Liabilities Equity CurrentAssets CurrentLiabilities ProfitLoss CashFlowsFromUsedInOperatingActivities CashFlowsFromUsedInInvestingActivities CashFlowsFromUsedInFinancingActivities CostOfSales GrossProfit ShorttermBorrowings LongtermBorrowings Inventories TradeReceivables TradeAndOtherCurrentReceivables".split()
idx={k:i for i,k in enumerate(ids)}
out=collections.defaultdict(dict)
def num(x):
 try:return int(x.replace(',',''))
 except:return None
cols="stockCode corp_code bsns_year reprt_code fs_div account_id sj_div currency thstrm_amount frmtrm_amount bfefrmtrm_amount rcept_no".split()
for b in pq.ParquetFile(sys.argv[1]).iter_batches(65536,columns=cols):
 for x in b.filter(pc.equal(b.column('reprt_code'),'11011')).to_pylist():
  year=x['bsns_year'];stock=x['stockCode'];basis=x['fs_div']
  if year not in ['2023','2024','2025'] or stock not in krx or x['currency']!='KRW' or basis not in ['CFS','OFS']:continue
  i=idx.get((x['account_id'] or '').replace('ifrs-full_',''))
  if i==None or x['sj_div'] not in (['IS','CIS'] if i in [0,1,9,13,14] else ['CF'] if i in [10,11,12] else ['BS']):continue
  row=out[year+basis].setdefault(x['corp_code'],[stock,x['rcept_no'],{}])
  if row[1]!=x['rcept_no']:continue
  v=[num(x[k]) for k in ['bfefrmtrm_amount','frmtrm_amount','thstrm_amount']]
  if v[2]!=None:row[2][i]=v
for key,v in out.items():
 print(key,len(v),sum(0 in r[2] and 1 in r[2] for r in v.values()),v.get('00126380',[0,0,{}])[2].get(0))
 json.dump(v,open('public/'+key+'.json','w'),separators=(',',':'))
