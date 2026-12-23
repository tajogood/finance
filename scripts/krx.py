"""Refresh KRX industry map from the KIND corporate listing download."""
import html,json,re,sys
s=open(sys.argv[1],'rb').read().decode('cp949')
out={}
for r in re.findall('<tr.*?>(.*?)</tr>',s,re.S|re.I):
 c=[html.unescape(re.sub(r'<[^>]+>','',x).strip()) for x in re.findall(r'<td[^>]*>(.*?)</td>',r,re.S|re.I)]
 if len(c)>=4 and re.fullmatch('[A-Z0-9]{6}',c[2]):out[c[2]]=[c[0],c[1],c[3]]
assert len(out)>2000
print(len(out))
json.dump(out,open('app/krx.json','w'),ensure_ascii=False,separators=(',',':'))
