import re,sys
def resolve(path, choose):
    s=open(path).read()
    pat=re.compile(r'<<<<<<< [^\n]*\n(.*?)=======\n(.*?)>>>>>>> [^\n]*\n', re.S)
    i=[0]
    def rep(m):
        r=choose(i[0], m.group(1), m.group(2)); i[0]+=1; return r
    s=pat.sub(rep,s)
    open(path,'w').write(s)
    return i[0]
