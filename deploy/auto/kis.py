import datetime, getpass, http.server, json, re, time, urllib.request, urllib.parse
ORIGIN='http://127.0.0.1:18763'
BASE='https://openapi.koreainvestment.com:9443'
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*a): return None
client=urllib.request.build_opener(NoRedirect())
def request(path,headers,body=None):
    req=urllib.request.Request(BASE+path,data=json.dumps(body).encode() if body else None,headers={'Content-Type':'application/json',**headers})
    with client.open(req,timeout=6) as r:return json.load(r)
def quote(code):
    p=urllib.parse.urlencode({'FID_COND_MRKT_DIV_CODE':'J','FID_INPUT_ISCD':code})
    result=request('/uapi/domestic-stock/v1/quotations/inquire-price?'+p,{'authorization':'Bearer '+token,'appkey':key,'appsecret':secret,'tr_id':'FHKST01010100','custtype':'P'})
    v=result['output']
    if result['rt_cd']!='0' or int(v['stck_prpr'])<=0:raise ValueError()
    return dict(price=v['stck_prpr'],open=v['stck_oprc'],time=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).strftime('%Y-%m-%d %H:%M:%S'))
class Handler(http.server.BaseHTTPRequestHandler):
    def allowed(self):
        return self.path=='/quotes' and self.headers.get('Origin')==ORIGIN and self.headers.get('Host')=='127.0.0.1:18762'
    def reply(self,data):
        b=json.dumps(data).encode()
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin',ORIGIN)
        self.send_header('Access-Control-Allow-Methods','POST')
        self.send_header('Access-Control-Allow-Headers','X-Larix, Content-Type')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Type','application/json')
        self.send_header('Content-Length',str(len(b)))
        self.end_headers()
        self.wfile.write(b)
    def do_OPTIONS(self):
        if not self.allowed():return self.send_error(403)
        self.reply({})
    def do_POST(self):
        if not self.allowed() or self.headers.get('X-Larix')!='1':return self.send_error(403)
        try:
            n=int(self.headers['Content-Length'])
            if not 0<n<512:raise ValueError()
            codes=json.loads(self.rfile.read(n))
            if not isinstance(codes,list) or len(codes)>20 or not all(re.fullmatch('[0-9A-Z]{6}',x) for x in codes):raise ValueError()
        except Exception:return self.send_error(400)
        data={}
        for code in dict.fromkeys(codes):
            try:data[code]=quote(code)
            except Exception:pass
            time.sleep(.3)
        self.reply(data)
if __name__=='__main__':
    key=getpass.getpass('KIS App Key: ').strip()
    secret=getpass.getpass('KIS App Secret: ').strip()
    try:token=request('/oauth2/tokenP',{},dict(grant_type='client_credentials',appkey=key,appsecret=secret))['access_token']
    except Exception:raise SystemExit('KIS authentication failed. Check keys and network.')
    print('KIS ready. Keep open while using the operator page. Restart to renew expired token.')
    http.server.HTTPServer(('127.0.0.1',18762),Handler).serve_forever()
