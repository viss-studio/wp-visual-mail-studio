from html.parser import HTMLParser
from pathlib import Path
import re,json,html
class Index(HTMLParser):
 def __init__(self,s):
  super().__init__(convert_charrefs=False);self.s=s;self.lines=[0]+[m.end() for m in re.finditer('\n',s)];self.rows=[];self.body=False;self.feed(s)
 def posn(self):
  l,c=self.getpos();return self.lines[l-1]+c
 def handle_starttag(self,t,a):
  if t=='body':self.body=True
  if not self.body:return
  raw=self.get_starttag_text(); off=self.posn();attrs=dict(a);self.rows.append([off+len(raw)-1,off+len(raw)-1,'mark','']) if t in ('a','img') or 'background' in attrs else None
  for m in re.finditer(r'\b(href|src|alt|background|style)="([^"]*)"',raw):
   k,v=m.group(1,2)
   if k=='style':
    if 'background-image' not in v:continue
    n=re.search(r"url\('([^']+)'\)",v);self.rows.append([off+m.start(2)+n.start(1),off+m.start(2)+n.end(1),'bgstyle',html.unescape(n[1])]);continue
   self.rows.append([off+m.start(2),off+m.end(2),k,html.unescape(v)])
 def handle_data(self,s):
  if self.body and s.strip():self.rows.append([self.posn(),self.posn()+len(s),'text',s])
files=['quantumplay']; data=[]
for f in files:
 s=Path('templates/'+f+'.html').read_text();data.append(sorted(Index(s).rows))
Path('src/slots.json').write_text(json.dumps(data,ensure_ascii=False))
