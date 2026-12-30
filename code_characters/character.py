"""Characters from a recipe. HOOBLE is a short list of knobs; character(knobs) turns it into triangles with colours."""
import math, numpy as np, random
from .shapes import *
BASE=dict(name='Someone',seed=1,skin='#f0c3a2',blush='#e88f7d',freckles=0,eye='#3f7fd0',eye_size=1.,smile=.4,hair='#1b1a2b',curls=46,curl=.62,hair_len=9.5,hat='#3d5c8c',hat_tall=1.,hat_bend=1.,brim=1.,flower='#f6f1ea',hat_band='#5a3b26',shirt='#e9e0cd',cloth='#40659a',cloth_dark='#2c4a78',cuffs='#a9bcd3',boots='#5b3a24',embroidery=('#f3e9ef','#e79ab0'),pack='#6b4429',pack_size=1.,lantern=True,weapon='tulip',build=1.,tall=1.,ears=0.)
def character(k,q=1.,pose=None):                                                                              # pose: where the hands and elbows are (see run.py)
    k={**BASE,**k}; rnd=np.random.default_rng(k['seed']); S=[]; BONE=[]; part='body'; I=lambda n,lo=4: max(lo,int(round(n*q)))
    def add(T,c,gloss=False,glow=0.): S.append((T,rgb(c),gloss,glow)); BONE.extend([part]*len(T))
    W=k['build']; g='#c79a45'; steel='#8f97a6'
    # ---- boots and legs
    for s in(-1,1):
        x=2.75*s; L_='R' if s<0 else 'L'; part='foot'+L_
        add(ball((x*1.08,-1.5,1.15),(1.95,3.0,1.35),q,turn(0,0,-9*s*-1),.85),k['boots']); add(ball((x*1.08,-1.45,.38),(2.1,3.2,.42),q,turn(0,0,9*s),.6),'#2f1e14')
        part='shin'+L_; add(lathe([(1.75,1),(1.7,3),(1.85,5),(2.15,6.6),(1.7,6.7)],(x,.2,0),n=I(22),rows=I(14)),k['boots']); add(ring((x,.2,6.5),2.12,.22,n=I(26),s=I(6)),'#3d2616')
        for z in(2.3,3.3,4.3,5.3): add(tube([(x-.8,-1.5-.05*z,z),(x,-1.85,z+.12),(x+.8,-1.5-.05*z,z)],.13,I(6),I(5)),'#d8b98a')
        add(tube([(x,.2,6),(x,.2,9)],1.35,I(4),I(12)),k['skin']); part='thigh'+L_; add(ring((x,.2,8.3),2.5*W,.55,n=I(30),s=I(8),flat=(.7,1.5)),k['cuffs'])
        add(lathe([(2.35*W,8.3),(2.95*W,10),(3.2*W,12.2),(3.15*W,14.5),(2.7*W,16.6)],(x*.98,.1,0),n=I(30),rows=I(18)),k['cloth'])
        # embroidered flowers up the leg
        spots=[(-62,14.0),(-88,12.4),(-58,11.3),(-100,10.4),(-74,9.7)] if s>0 else [(-112,10.5),(-86,11.4)]
        R=lambda z: np.interp(z,[8.3,10,12.2,14.5,16.6],[2.35,2.95,3.2,3.15,2.7])*W+.04
        pt=lambda a,z: np.array([x*.98+R(z)*math.cos(rad(a)),.1+R(z)*math.sin(rad(a)),z])
        add(tube([pt(a,z) for a,z in spots],.09,I(18),I(5)),'#7fa05c')
        for i,(a,z) in enumerate(spots):
            c=pt(a,z); M=along(c*0,[math.cos(rad(a)),math.sin(rad(a)),0])
            for j in range(5): b=j*2*math.pi/5; add(ball(c+np.matmul(M,[.36*math.cos(b),.36*math.sin(b),.05]),(.27,.27,.09),q*.45,M),k['embroidery'][i%2])
            add(ball(c+np.matmul(M,[0,0,.12]),.15,q*.4),'#f0c04a'); add(ball(pt(a+15,z-.5),(.12,.12,.34),q*.4),'#7fa05c')
    # ---- body
    part='body'
    body=[(4.6*W,14.6),(5.0*W,16.3),(4.5*W,18.4),(4.0*W,20.6),(3.7*W,22.6),(2.6,24.2),(1.5,25)]
    add(ball((0,.2,15.9),(5.3*W,3.15*W,2.6),q),k['cloth']); add(lathe([(4.2*W,17.2)]+body[2:],sy=.8,n=I(36),rows=I(20)),k['shirt'])
    rb=lambda z: np.interp(z,[p[1] for p in body],[p[0] for p in body])
    fr=lambda a,z,o=0.: np.array([(rb(z)+o)*math.cos(rad(a)),(rb(z)+o)*.8*math.sin(rad(a)),z])
    skin=lambda z0,z1,o,a0,a1,n=9: lathe([(rb(z)+o,z) for z in np.linspace(z0,z1,n)],sy=.8,a0=a0,a1=a1,n=I(26),rows=0)
    add(skin(16.2,18.4,.22,0,360),k['cloth']); add(skin(18,22.0,.26,-133,-47),k['cloth'])                       # trousers top and bib
    add(skin(18.9,21.0,.38,-110,-70,5),k['cloth_dark']); add(tube([fr(a,21.05,.42) for a in range(-111,-68,6)],.12,I(9),I(5)),'#d9c08c'); add(tube([fr(a,22.0,.3) for a in range(-133,-46,7)],.17,I(14),I(6)),k['cloth_dark'])
    for a in(-101,-90,-79): c=fr(a,19.9,.5); [add(ball(c+[.24*math.cos(j*1.257),-.02,.24*math.sin(j*1.257)],(.17,.09,.17),q*.4),k['embroidery'][1 if a==-90 else 0]) for j in range(5)]
    add(tube([fr(a,17.4,.42) for a in np.linspace(0,360,40)],.62,40,I(8),(1,.28),cap=False),'#6b4226')            # belt and buckle
    b=fr(-90,17.4,.62)
    for p in([(-.85,-.7),(.85,-.7)],[(.85,-.7),(.85,.7)],[(.85,.7),(-.85,.7)],[(-.85,.7),(-.85,-.7)]): add(tube([b+[u,-.12,v] for u,v in p],.17,I(3,3),I(6)),g,True)
    for s in(-1,1):                                                                                             # straps: denim in front, leather for the pack
        add(tube([fr(-90+33*s,21.7,.42),fr(-90+36*s,23.0,.75),(2.3*s,-.4,25.0),(2.3*s,1.6,24.6),(1.6*s,3.2,22)],.62,I(18),I(8),(.3,1)),k['cloth']); add(ball(fr(-90+33*s,21.6,.62),(.42,.2,.42),q*.6),g,True)
        add(tube([(3.4*s,2.6,23.4),(3.3*s,0,24.75),(3.35*s,-2.3,23.3),(3.75*s,-3.2,20.6),(4.3*s,-1.9,17.8),(4.2*s,2,17)],.62,I(24),I(8),(.32,1)),k['pack'])
        add(tube([(0,-1.0,25.3),(1.0*s,-2.1,24.7),(2.2*s,-1.9,24.0)],[.35,.75,.3],I(8),I(8),(.35,1)),k['shirt'])   # collar
    # ---- arms: one hand on the strap, the other holds Tulip
    hR,hL=np.array([-9.6,-4.6,19.6]),np.array([3.75,-4.0,20.4]); aR,aL=np.array([-3.6,-1.0,16.]),np.array([.4,-.3,1.]); sR,sL=[(-3.0,.2,23.2),(-5.6,-.1,21.2),(-7.5,-1.6,18.7),(-9.1,-3.9,19.2)],[(3.0,.2,23.2),(6.0,.3,21.0),(7.1,-1.6,18.4),(4.9,-3.5,19.7)]
    if pose: hR,hL,aR,aL,sR,sL=[pose[n] for n in('hR','hL','aR','aL','sR','sL')]
    for p,r in((sR,0),(sL,1)):
        part='sleeve'+'RL'[r]
        add(tube(p,[1.35,1.9,2.15,1.15],I(20),I(16)),k['shirt']); e=np.array(p[-1]); d=norm(np.array(p[-1])-np.array(p[-2])); add(ring(e,1.12,.3,rot=along(e,e+d),n=I(20),s=I(6)),k['shirt'])
    for h,ax in((hR,norm(aR)),(hL,norm(aL))):
        part='handR' if h[0]<0 else 'handL'
        add(ball(h,(1.0,1.05,1.2),q),k['skin']); side=norm(np.cross(ax,[0,-1.,0])); fwd=np.cross(side,ax)
        for i in range(4): c=h+ax*(.78-.52*i); add(tube([c+side*1.0*(1 if h[0]>0 else -1),c+fwd*-1.0+side*.7*(1 if h[0]>0 else -1),c+fwd*-1.15-side*.35*(1 if h[0]>0 else -1)] if fwd[1]>0 else [c+side*1.0*(1 if h[0]>0 else -1),c+fwd*1.0+side*.7*(1 if h[0]>0 else -1),c+fwd*1.15-side*.35*(1 if h[0]>0 else -1)],.3,I(7),I(7)),k['skin'])
    # ---- head
    part='head'
    H=np.array([0,-.2,29.6]); hr=np.array([5.35,4.95,5.05]); add(tube([(0,0,24),(0,0,26.5)],1.35,I(4),I(14)),k['skin']); add(ball(H,hr,q*2),k['skin'])
    def on(x,z,o=0.):                                                                                            # the point on the face at x, z
        t=max(0,1-(x/hr[0])**2-((z-H[2])/hr[2])**2); return np.array([x,H[1]-math.sqrt(t)*hr[1]-o,z])
    def dot(x,z,a,b,c,o,top=1.,glow=0.,gloss=False):                                                              # a painted spot that follows the face
        n=I(30,12); w=np.linspace(0,2*math.pi,n+1); P=np.array([[on(x+a*f*math.cos(v),z+b*f*math.sin(v)*(top if math.sin(v)>0 else 1),o) for v in w] for f in(0.001,.35,.7,1.)]); add(both(grid(P)),c,gloss,glow)
    for s in(-1,1):
        E=k['eye_size']; ex,ez=2.15*s,29.0
        dot(3.35*s,26.9,1.05,.62,k['blush'],.02); dot(ex,ez,1.12*E,1.38*E,'#fbfaf7',.05); dot(ex-.05*s,ez-.02,.92*E,1.2*E,'#15264a',.08); dot(ex-.05*s,ez-.08,.82*E,1.06*E,k['eye'],.11); dot(ex-.05*s,ez-.5*E,.58*E,.52*E,'#8fd0ff' if k['eye']=='#2f86e6' else k['cuffs'],.13); dot(ex-.05*s,ez+.05,.42*E,.58*E,'#070b16',.15)
        dot(ex-.36,ez+.52*E,.3*E,.36*E,'#ffffff',.18,glow=1.); dot(ex+.34,ez-.5*E,.15*E,.17*E,'#ffffff',.18,glow=.9)
        add(tube([on(ex+u*1.22*E,ez+E*(1.4*math.sqrt(max(0,1-u*u))*.98+.02),.16) for u in np.linspace(-.98*1,.98,9)],[.06,.17,.2,.17,.08],I(14),I(6)),'#120e18')
        add(tube([on(ex+s*1.15*E,ez+.35*E,.16),on(ex+s*1.5*E,ez+.75*E,.2)],[.14,.03],I(4),I(5)),'#120e18')
        add(tube([on(ex-.95*s,ez+1.9*E,.1),on(ex+.1*s,ez+2.12*E,.12),on(ex+1.1*s,ez+1.85*E,.1)],[.08,.2,.05],I(9),I(6)),k['hair'])
        add(ball((5.25*s,.2,28.6),(.6,.95,1.35),q,turn(0,8*s,0)),k['skin']); L=k['ears']
        if L: add(tube([(5.0*s,.2,28.6),(6.8*s,.5,29.3),(5.3*s+L*3.2*s,1.2,30.2+L*.9)],[1.1,.8,.06],I(10),I(10),(1,.4),(0,0,1)),k['skin'])
    add(ball(on(0,27.75,-.02),(.42,.42,.36),q*.8),k['skin']); add(ball(on(0,27.62,.2),(.24,.14,.14),q*.5),k['blush'])
    m=k['smile']; add(tube([on(-1.0,26.05+.35*m,.05),on(-.5,25.95-.05*m,.07),on(0,25.9-.16*m,.07),on(.5,25.95-.05*m,.07),on(1.0,26.05+.35*m,.05)],[.04,.12,.15,.12,.04],I(14),I(6)),'#a34b45'); add(ball(on(0,25.35-.1*m,.0),(.5,.12,.16),q*.5),'#dd8d7c')
    for i in range(k['freckles']):
        x,z=(rnd.normal(0,2.5),rnd.normal(27.6,.75)); 
        if abs(x)<4.3 and 25.3<z<30 and min(math.hypot((x-e)/1.35,(z-29)/1.6) for e in(-2.15,2.15))>1: r=rnd.uniform(.06,.115); dot(x,z,r,r,'#b8714d',.03)
    # ---- hair: a cap and many curls
    part='hair'
    add(lathe([(5.5,30.6),(5.62,32),(5.0,34),(3,35)],(0,.35,0),sy=.94,n=I(34),rows=I(12),a0=-28,a1=208),k['hair']); add(ball((0,1.5,29.3),(5.45,4.4,5.0),q),k['hair'])
    n=k['curls']; hc=np.array(rgb(k['hair'])); tone=lambda: '#%02x%02x%02x'%tuple(int(255*min(1,max(0,v))) for v in hc*rnd.uniform(.75,1.75)+rnd.uniform(0,.02))
    def curl(a,b,L,r,turns,R):                                                                                    # one ringlet from a to b
        N=I(9*turns+6,10); t=np.linspace(0,1,N); c=smooth([a,(np.array(a)+b)/2+[0,0,.3],b],N); ph=rnd.uniform(0,6.28); w=R*np.minimum(1,t*3+.25)*(1-.35*t); p=c+np.stack([w*np.cos(ph+t*turns*6.283),w*np.sin(ph+t*turns*6.283),0*t],-1); add(tube(p,r*(1-.8*t**2.2)+.03,N,I(7,4)),tone())
    for i in range(n):
        lay=i%3; a=math.radians(-90+rnd.uniform(-7,7)+46+(268)*((i*.618)%1)); R0=5.25+.45*lay; L=k['hair_len']*rnd.uniform(.72,1.08)*(1 if math.sin(a)>-.35 else .86); z0=32.4-lay*.8
        A=np.array([R0*math.cos(a),R0*.93*math.sin(a)+.2,z0]); f=1.12+.13*lay; B=np.array([R0*f*math.cos(a),R0*f*math.sin(a)+.5,z0-L]); curl(A,B,L,.42*(.75+.5*k['curl']),1+L*.3*k['curl'],k['curl']*1.05)
    for i,x in enumerate(np.linspace(-3.9,3.9,9)): s=1 if x>=.6 else -1; curl(np.array([x*.8,-4.9,33.8]),on(max(-4.6,min(4.6,x+1.1*s)),31.9-.28*abs(x),.35),3,.36,1.1,.32)
    # ---- hat
    part='hat'
    tilt=turn(-4,3,0); hc0=np.array([0,.2,33.6]); a=np.linspace(0,2*math.pi,I(72)+1); t=np.linspace(0,1,I(12,5))[:,None]; Rb=5.35+(5.6*k['brim'])*t*(1+.07*np.sin(2*a+.6)+.04*np.sin(5*a))
    zb=-1.9*t**1.6*(.55+.45*np.cos(2*a))+.55*t*np.sin(3*a+.9)+.9*t*np.maximum(0,-np.sin(a))**2; top=np.stack([Rb*np.cos(a),Rb*np.sin(a)*.97,zb+.16],-1); bot=top-[0,0,.32]
    P=np.concatenate([top,bot[::-1],top[:1]]); f=lambda P: np.matmul(P,tilt.T)+hc0; add(out(grid(f(P))),k['hat'])
    b=k['hat_bend']; h=k['hat_tall']; path=[(0,0,-.3),(.1,.4,3.2*h),(.8*b,.8,6.6*h),(3.0*b,1.1,9.2*h),(5.9*b,1.1,9.3*h+(1-b)*2.5),(8.3*b,.8,7.0*h+(1-b)*6)]; n_=I(44,12); p=smooth(path,n_); r=smooth([5.6,4.75,3.5,2.35,1.35,.12],n_)[:,0]*(1+.035*np.sin(np.linspace(0,30,n_))*np.linspace(.3,1.6,n_)); add(tube(f(p),r,n_,I(34,9),up=(1,0,0)),k['hat'])
    add(ring(f(np.array([[.05,.1,1.1]]))[0],5.42,.75,rot=tilt,n=I(54),s=I(8),flat=(.25,1)),k['hat_band'])
    c0=f(np.array([[1.9,-5.35,1.15]]))[0]
    for u,v in(((-.9,-.85),(.9,-.85)),((.9,-.85),(.9,.85)),((.9,.85),(-.9,.85)),((-.9,.85),(-.9,-.85))): add(tube([c0+[u[0],.35*abs(u[0])*(u[0]>0),u[1]],c0+[v[0],.35*abs(v[0])*(v[0]>0),v[1]]],.18,I(3,3),I(6)),g,True)
    for w in np.linspace(0,2*math.pi,I(40,8),endpoint=False):                                                      # stitches round the brim
        j=[np.array([np.interp(v%(2*math.pi),a,top[-2 if len(top)>5 else -1,:,i]) for i in range(3)])+[0,0,.03] for v in(w,w+.07)]; add(tube(f(np.array(j)),.075,3,4),'#c9b48a')
    c=f(np.array([[-3.2,-5.0,1.5]]))[0]; M=along([0,0,0],[-.5,-1,.25])                                             # the flower
    for j in range(5): w=j*2*math.pi/5+.3; M2=np.matmul(M,turn(0,0,math.degrees(w))); add(ball(c+np.matmul(M,[.82*math.cos(w),.82*math.sin(w),.25]),(.82,.52,.14),q*.8,np.matmul(M2,turn(0,-14,0))),k['flower'])
    add(ball(c+np.matmul(M,[0,0,.42]),.36,q*.7),'#eeb63c')
    for w in(.35,2.5): add(ball(c+np.matmul(M,[1.45*math.cos(w),1.45*math.sin(w),-.05]),(.9,.4,.1),q*.6,np.matmul(M,turn(0,0,math.degrees(w)))),'#6f9250')
    # ---- the backpack: a small observatory
    part='pack'
    s=k['pack_size']; add(ball((0,6.2,19.2),(5.0*s,3.0*s,5.0*s),q*1.5,box=.5),k['pack']); add(ball((0,6.5,22.6),(5.25*s,3.3*s,1.9),q,box=.55),'#7d5233'); add(ball((0,9.3,17.6),(3.0,1.1,2.4),q,box=.5),'#7d5233')
    for x in(-5.4*s,5.4*s): add(ball((x,6.0,17.6),(1.2,2.0,2.5),q,box=.55),'#7d5233')
    roll=[(x,6.4,25.7) for x in(-7,0,7)]; add(tube(roll,1.75,I(6),I(20)),'#8a6a48'); add(tube([(-7.15,6.4,25.7),(7.15,6.4,25.7)],1.25,I(3,3),I(16)),'#cbb489')
    for x in(-3.6,3.6): add(ring((x,6.4,25.7),1.85,.3,rot=turn(0,90,0),n=I(24),s=I(6),flat=(.5,1.3)),'#4a2d1a')
    for i,(x,y,z) in enumerate(((5.9,5.2,24.6),(7.0,6.6,23.6))): add(tube([(x*s,y,16.5),(x*s+.5,y,z)],.62,I(4),I(12)),g,True); add(ball((x*s+.5,y,z),(.8,.8,.4),q*.7),'#8f6a2a',True)
    if k['lantern']:
        part='lantern'
        c=np.array([9.0*s,3.6,15.4]); add(tube([(6.6*s,4.6,20.4),(8.7*s,3.7,20.0),(9.0*s,3.6,18.4)],.14,I(8),I(5)),'#3b2b1f'); add(lathe([(.0,2.9),(.5,2.6),(1.3,1.7),(1.35,1.5)],c,n=I(18),rows=0),g,True); add(lathe([(1.35,-1.4),(1.35,-1.9),(0,-1.95)],c,n=I(18),rows=0),g,True); add(ball(c,(.95,.95,1.45),q*.8),'#ffcf6a',False,1.5)
        for j in range(4): w=j*math.pi/2+.4; add(tube([c+[1.15*math.cos(w),1.15*math.sin(w),-1.5],c+[1.15*math.cos(w),1.15*math.sin(w),1.6]],.1,3,5),g,True)
    # ---- what the hand holds
    part='handR'; ax=norm(aR); M=along([0,0,0],ax); hold=hR; pt=lambda z: hold+ax*z
    if k['weapon']=='tulip':
        add(lathe([(.62,-6),(.6,-2),(.6,3.2)],pt(0),n=I(16),rows=0,rot=M),'#4b2e1f')
        for z in np.arange(-5.6,3,.62): add(ring(pt(z),.63,.17,rot=np.matmul(M,turn(9,0,0)),n=I(18),s=I(5)),'#5f3b28')
        add(lathe([(.56,3.2),(.56,8.8)],pt(0),n=I(16),rows=0,rot=M),steel,True)
        for z in(3.2,3.6,8.2,8.7,-6.1): add(ring(pt(z),.78,.24,rot=M,n=I(20),s=I(6)),g,True)
        add(lathe([(.4,-8.6),(1.1,-7.6),(1.15,-7),(.7,-6.2)],pt(0),n=I(18),rows=I(8),rot=M),steel,True); add(ball(pt(-8.7),(.28,.28,.4),q*.5,M),g,True); add(ball(pt(10.9),(1.5,1.5,1.75),q,M),'#aeb6c4',True)
        for cnt,R,L,cu,ph in((6,1.55,4.6,.0,0.),(6,1.95,3.9,.75,.52)):                                              # steel petals round a glowing heart
            for j in range(cnt):
                u=np.linspace(0,1,I(12,5))[:,None]; v=np.linspace(-1,1,I(9,4)); w=ph+j*2*math.pi/cnt; wid=.62*np.sin(np.clip(u*.9+.14,0,1)*math.pi)**.75; rr=.55+R*np.sin(np.clip(u*1.25,0,1)*math.pi/2)-(1-cu/.75)*1.05*u**2+cu*np.maximum(0,u-.55)**1.3*2.2; an=w+v*wid*(1-.15*u)
                P=np.stack([rr*np.cos(an)*(1-.05*v*v),rr*np.sin(an)*(1-.05*v*v),9.0+L*u+0*v],-1); add(both(grid(np.matmul(P,M.T)+hold)),steel,True)
        add(ball(pt(13.2),(.75,.75,1.0),q*.7,M),'#79c4ff',False,1.6)
    elif k['weapon']=='staff': add(tube([pt(-16),pt(-6),pt(4)+[.3,0,0],pt(13)],[.5,.55,.5,.6],I(20),I(9)),'#6b4a2c'); add(ring(pt(15),1.7,.36,rot=np.matmul(M,turn(90,0,0)),n=I(26),s=I(7)),'#6b4a2c'); add(ball(pt(15),1.0,q),k['eye'],False,1.4)
    elif k['weapon']=='spoon': add(tube([pt(-7),pt(9)],.42,I(4),I(9)),'#a5763f'); add(ball(pt(11),(1.5,.5,2.2),q,M),'#a5763f')
    elif k['weapon']=='lute': add(ball(pt(-3)+[0,-1,0],(2.8,1.1,3.4),q,M),'#a8662c'); add(tube([pt(0),pt(9)],.45,I(4),I(8)),'#5b3519'); add(ball(pt(9.6),(.75,.4,1.1),q*.7,M),'#5b3519'); add(ring(pt(-2.6)+[0,-2.1,0],.8,.12,rot=turn(90,0,0),n=I(18),s=5),'#2d1a0d')
    out_=[(T*np.array([1,1,1.]) if k['tall']==1 else T*k['tall'],c,gl,em) for T,c,gl,em in S]
    return dict(pack(out_),B=np.array(BONE))
def pack(S):
    n=[len(s[0]) for s in S]; side=[(np.arange(m)>=m//2)*1 if m%2==0 and m>1 and np.allclose(s[0][:m//2],s[0][m//2:,::-1]) else np.zeros(m,int) for m,s in zip(n,S)]
    return dict(V=np.concatenate([2*i+q for i,q in enumerate(side)]),T=np.concatenate([s[0] for s in S]),C=np.repeat(np.array([s[1] for s in S]),n,0),G=np.repeat([s[2] for s in S],n),E=np.repeat([s[3] for s in S],n),shapes=len(S))
def base(seed=3,q=1.,R=13.5):                                                                                       # a display base with moss, grass and mushrooms
    r=np.random.default_rng(seed); S=[]; I=lambda n,lo=4:max(lo,int(n*q)); add=lambda T,c,g=False,e=0.: S.append((T,rgb(c),g,e))
    add(lathe([(R+.6,-2.6),(R+.6,-2.1),(R+.1,-1.7),(R,-.7),(R-.3,-.45)],n=I(90),rows=0),'#2a2320',True); add(lathe([(R-.3,-.5),(R-.8,-.12),(R*.6,-.02),(.01,0)],n=I(60),rows=I(10)),'#5a4a35')
    for i in range(17): a,d=r.uniform(0,6.28),R*math.sqrt(r.uniform(.12,.8)); add(ball((d*math.cos(a),d*math.sin(a),-.1),(r.uniform(.8,2.1),r.uniform(.8,1.8),r.uniform(.15,.42)),q*.6,turn(0,0,r.uniform(0,90)),.75),['#7b7a74','#5f7a3e','#6d8a48','#8a857a'][i%4])
    for i in range(46):
        a,d=r.uniform(0,6.28),R*r.uniform(.62,.9); c=np.array([d*math.cos(a),d*math.sin(a),-.1])
        for j in range(5): e=r.normal(0,.55,2); add(tube([c+[e[0]*.3,e[1]*.3,0],c+[e[0]*.8,e[1]*.8,.8],c+[e[0]*1.7,e[1]*1.7,r.uniform(1.2,2.3)]],[.1,.08,.01],I(5,3),3),['#6f9a45','#86ad52','#567d38'][j%3])
    for x,y,h,w in((8.6,-7.4,2.6,1.6),(10.2,-5.6,1.6,1.05),(7.0,-9.3,1.2,.85),(-10.8,1.6,2.0,1.2)):
        add(tube([(x,y,-.2),(x+.12,y,h)],[.42*w/1.4,.3*w/1.4],I(5),I(9)),'#efe4cf'); add(lathe([(w,h-.15),(w*.92,h+.35),(w*.55,h+.85),(.01,h+1.0)],(x+.12,y,0),n=I(24),rows=I(10)),'#c8453a')
        for j in range(6): b=j*2.4; d=w*(.3+.09*j); add(ball((x+.12+d*math.cos(b),y+d*math.sin(b),h+.98-.62*(d/w)**2),(.17*w,.17*w,.1),q*.35),'#f7efe2')
    for x,y in((-6.2,-9.3),(3.0,-11.0),(-9.6,-5.6)):
        add(tube([(x,y,0),(x+.1,y,1.5)],.08,I(4,3),4),'#6f9a45')
        for j in range(5): b=j*1.257; add(ball((x+.1+.33*math.cos(b),y-.05,1.6+.33*math.sin(b)),(.26,.1,.26),q*.4),'#f3e9ef')
        add(ball((x+.1,y-.16,1.6),.15,q*.35),'#f0c04a')
    return pack(S)
def join(parts):
    k=np.cumsum([0]+[int(p['V'].max())+2 for p in parts[:-1]]); return dict({f:np.concatenate([p[f] for p in parts]) for f in 'TCGE'},V=np.concatenate([p['V']+a for p,a in zip(parts,k)]))
def place(m,at=(0,0,0),size=1.,rz=0): return dict(m,T=np.matmul(m['T']*size,turn(0,0,rz).T)+np.asarray(at,float))
