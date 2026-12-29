import sys,json,logging
logging.disable(logging.CRITICAL)
from weasyprint import HTML
import pypdfium2
src,out,png,width=sys.argv[1:5]
doc=HTML(src).render()
boxes={}
def walk(b,page):
    e=getattr(b,'element',None)
    if e is not None and hasattr(b,'width') and hasattr(e,'get') and not getattr(b,'pseudo_type',None):
        s=e.get('data-sid')
        if s and s not in boxes:
            try: boxes[s]=[b.border_box_x(),b.border_box_y(),b.border_width(),b.border_height()]
            except Exception: pass
    for c in getattr(b,'all_children',lambda:[])(): walk(c,page)
walk(doc.pages[0]._page_box,0)
json.dump(boxes,open(out,'w'))
if png:
    pdf=doc.write_pdf(); d=pypdfium2.PdfDocument(pdf); d[0].render(scale=96/72).to_pil().crop((0,0,int(doc.pages[0].width),min(int(width),int(doc.pages[0].height)))).save(png)
