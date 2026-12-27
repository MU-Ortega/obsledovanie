# Возвращает в osifont-italic буквы ё, Ё, Э из версии osifont 06777f2 (2021-12-07) и добавляет знаки … “ ” „
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
import math
new=TTFont('osi/osifont-italic.ttf'); reg=TTFont('osi/osifont.ttf'); old=TTFont('old.ttf')
cn,cr,co=new.getBestCmap(),reg.getBestCmap(),old.getBestCmap(); assert old['head'].unitsPerEm==new['head'].unitsPerEm
# угол наклона по букве Н
import numpy as np
def pts(f,c,ch): return np.array(f['glyf'][c[ord(ch)]].getCoordinates(f['glyf'])[0],float)
r=pts(reg,cr,'Г');ys=r[:,1]; i=pts(new,cn,'Г'); ang=-new['post'].italicAngle; tan=(i[ys.argmax(),0]-i[ys.argmin(),0]-(r[ys.argmax(),0]-r[ys.argmin(),0]))/(ys.max()-ys.min()) if len(r)==len(i) else math.tan(math.radians(ang))
print('угол по таблице',ang,'по буквам',round(math.degrees(math.atan(tan)),1))
def shift0(): return i[ys.argmin(),0]-r[ys.argmin(),0]-tan*ys.min() if len(r)==len(i) else 0
gs_old,gs_new=old.getGlyphSet(),new.getGlyphSet(); dx=shift0(); print('сдвиг',dx)
def put(name,draws,adv):
    pen=TTGlyphPen(None)
    for gs,g,tr in draws:
        rec=DecomposingRecordingPen(gs); gs[g].draw(rec); rec.replay(TransformPen(pen,tr))
    gl=pen.glyph(); new['glyf'][name]=gl; gl.recalcBounds(new['glyf']); new['hmtx'][name]=(adv,gl.xMin)
for ch in 'ёЁЭ':
    g=co[ord(ch)]; put(cn[ord(ch)],[(gs_old,g,(1,0,tan,1,dx,0))],old['hmtx'][g][0])
def add(ch,parts,adv):
    n='uni%04X'%ord(ch); order=new.getGlyphOrder(); new.setGlyphOrder(order+[n]); put(n,parts,adv)
    for t in new['cmap'].tables:
        if t.isUnicode(): t.cmap[ord(ch)]=n
# строчная "з" в osifont почти с прописную и читается как цифра 3: уменьшаем до высоты других строчных,
# толщину горизонтальных штрихов сохраняем
def low(y):
    X=[5,146,626,767,1149,1295]; k=(1002-428)/862; Y=[5,146]; Y+= [Y[1]+480*k]; Y+=[Y[2]+141]; Y+=[Y[3]+382*k]; Y+=[Y[4]+146]
    return float(np.interp(y,X,Y))
zr=reg['glyf'][cr[ord('з')]]; zg=new['glyf'][cn[ord('з')]]; R=zr.getCoordinates(reg['glyf'])[0]; assert len(R)==len(zg.coordinates)
from fontTools.ttLib.tables._g_l_y_f import GlyphCoordinates
zg.coordinates=GlyphCoordinates([(round(x*.97+tan*low(y)+dx),round(low(y))) for x,y in R]); zg.recalcBounds(new['glyf']); new['hmtx'][cn[ord('з')]]=(new['hmtx'][cn[ord('з')]][0],zg.xMin)
p=cn[ord('.')]; a=new['hmtx'][p][0]; add('…',[(gs_new,p,(1,0,0,1,k*a,0)) for k in range(3)],3*a)
for ch,s in (('“','‘'),('”','’'),('„',',')):
    if ord(s) in cn: q=cn[ord(s)]; a=new['hmtx'][q][0]; st=int(a*.75); add(ch,[(gs_new,q,(1,0,0,1,k*st,0)) for k in range(2)],a+st)
for t in ('fpgm','prep','cvt ','hdmx','VDMX','LTSH','DSIG'):
    if t in new: del new[t]
for g in new['glyf'].glyphs.values():
    g.expand(new['glyf']); 
    if hasattr(g,'program'): g.removeHinting()
for rec in new['name'].names:
    if rec.nameID in (1,3,4,6,16): rec.string='ObsledovanieDraft' if rec.nameID==6 else 'Obsledovanie Draft (osifont-italic mod)'
new.save('draft-italic.ttf'); new=TTFont('draft-italic.ttf'); new.flavor='woff2'; new.save('draft-italic.woff2')
