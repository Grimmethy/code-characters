"""A few shape functions that turn numbers into triangles. A character is a list of these with a colour each."""
import math, numpy as np
rad=math.radians
def rgb(h): return tuple(int(h[i:i+2],16)/255 for i in(1,3,5))
def norm(v): return v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-12)
def grid(P):                                                    # a net of points (rows, columns) to triangles
    A,B,C,D=P[:-1,:-1],P[1:,:-1],P[1:,1:],P[:-1,1:]
    T=np.concatenate([np.stack([A,B,C],2).reshape(-1,3,3),np.stack([A,C,D],2).reshape(-1,3,3)]); return T[np.linalg.norm(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]),axis=1)>1e-9]
def out(T):                                                     # closed shape: turn it so that the faces look outward
    m=T.reshape(-1,3).mean(0); v=((T[:,0]-m)*np.cross(T[:,1]-m,T[:,2]-m)).sum(); return T if v>0 else T[:,::-1]
def both(T): return np.concatenate([T,T[:,::-1]])               # thin sheet: seen from both sides
def turn(rx=0,ry=0,rz=0):
    a,b,c=map(rad,(rx,ry,rz)); X=np.array([[1,0,0],[0,math.cos(a),-math.sin(a)],[0,math.sin(a),math.cos(a)]]); Y=np.array([[math.cos(b),0,math.sin(b)],[0,1,0],[-math.sin(b),0,math.cos(b)]]); Z=np.array([[math.cos(c),-math.sin(c),0],[math.sin(c),math.cos(c),0],[0,0,1]]); return np.matmul(Z,np.matmul(Y,X))
def spow(v,e): return np.sign(v)*np.abs(v)**e
def ball(c,r,q=1.,rot=None,box=1.):                             # round or boxy (box under 1) lump; r = one size or three
    n=max(6,int(14*q)); u=np.linspace(-math.pi/2,math.pi/2,n+1)[:,None]; w=np.linspace(0,2*math.pi,2*n+1)[None]
    P=np.stack([spow(np.cos(u),box)*spow(np.cos(w),box),spow(np.cos(u),box)*spow(np.sin(w),box),spow(np.sin(u),box)*np.ones_like(w)],-1)*np.broadcast_to(r,3)
    if rot is not None: P=np.matmul(P,np.asarray(rot).T)
    return out(grid(P+np.asarray(c,float)))
def smooth(p,n):                                                # a soft curve through the points
    p=np.asarray(p,float); p=p[:,None] if p.ndim==1 else p; k=np.concatenate([[2*p[0]-p[1]],p,[2*p[-1]-p[-2]]]); t=np.linspace(0,len(p)-1-1e-9,n); i=t.astype(int); f=(t-i)[:,None]; a,b,c,d=k[i],k[i+1],k[i+2],k[i+3]
    return .5*((2*b)+(-a+c)*f+(2*a-5*b+4*c-d)*f*f+(-a+3*b-3*c+d)*f**3)
def tube(p,r,n=16,sides=10,flat=(1,1),up=(0,0,1),cap=True):     # a tapering tube along a curve: arms, straps, curls, hat
    p=smooth(p,n) if len(p)<n else np.asarray(p,float); m=len(p); r=np.clip(smooth(r,m)[:,0],.01,None) if np.ndim(r) and len(r)!=m else np.broadcast_to(np.asarray(r,float).ravel(),m) if np.ndim(r) else np.full(m,float(r))
    t=norm(np.gradient(p,axis=0)); u=np.asarray(up,float); u=u if abs(t[0]@u)<.95 else np.array([0,1.,0]); U=[]
    for q in t: u=u-(u@q)*q; u=u/np.linalg.norm(u); U.append(u)
    U=np.array(U); V=np.cross(t,U); a=np.linspace(0,2*math.pi,sides+1); P=p[:,None]+r[:,None,None]*(np.cos(a)[None,:,None]*U[:,None]*flat[0]+np.sin(a)[None,:,None]*V[:,None]*flat[1])
    if cap: P=np.concatenate([np.repeat(p[:1,None],sides+1,1),P,np.repeat(p[-1:,None],sides+1,1)])
    return out(grid(P))
def lathe(prof,c=(0,0,0),sx=1,sy=1,n=28,a0=0,a1=360,rows=24,rot=None): # turned shape: boots, body, handles, base. prof = (radius, height)
    p=smooth(prof,rows) if rows else np.asarray(prof,float); a=np.radians(np.linspace(a0,a1,n+1)); r=np.clip(p[:,0],0,None); P=np.stack([r[:,None]*np.cos(a)*sx,r[:,None]*np.sin(a)*sy,p[:,1,None]*np.ones(n+1)],-1); full=a1-a0>=360
    if full: P=np.concatenate([P[:1]*[0,0,1],P,P[-1:]*[0,0,1]])
    if rot is not None: P=np.matmul(P,np.asarray(rot).T)
    T=grid(P+np.asarray(c,float)); return out(T) if full else both(T)
def ring(c,R,r,sx=1,sy=1,rot=None,n=36,s=8,flat=(1,1)):
    a=np.linspace(0,2*math.pi,n+1); p=np.stack([R*np.cos(a)*sx,R*np.sin(a)*sy,0*a],-1); p=np.matmul(p,np.asarray(rot).T) if rot is not None else p; ax=np.array([0,0,1.]) if rot is None else np.asarray(rot)[:,2]
    b=np.linspace(0,2*math.pi,s+1); o=norm(p); P=p[:,None]+r*(np.cos(b)[None,:,None]*o[:,None]*flat[0]+np.sin(b)[None,:,None]*ax*flat[1]); return out(grid(P+np.asarray(c,float)))
def along(a,b):                                                 # turn "up" into the direction from a to b
    z=norm(np.asarray(b,float)-np.asarray(a,float)); x=norm(np.cross([0,1.,0],z)) if abs(z[1])<.95 else np.array([1.,0,0]); return np.stack([x,np.cross(z,x),z],1)
