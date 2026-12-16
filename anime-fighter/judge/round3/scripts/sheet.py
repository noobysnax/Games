import sys
from PIL import Image
out=sys.argv[1]; cols=int(sys.argv[2]); scale=float(sys.argv[3]); files=sys.argv[4:]
crop=None
ims=[Image.open(f).convert('RGB') for f in files]
ims=[i.resize((int(i.width*scale),int(i.height*scale))) for i in ims]
w=max(i.width for i in ims); h=max(i.height for i in ims)
rows=(len(ims)+cols-1)//cols
S=Image.new('RGB',(w*cols,h*rows),(0,0,0))
for k,i in enumerate(ims): S.paste(i,((k%cols)*w,(k//cols)*h))
S.save(out)
