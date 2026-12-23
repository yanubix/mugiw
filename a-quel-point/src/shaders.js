// Tous les matériaux du film. Chaque image est une fonction pure de uT (secondes).
window.SHADERS = (() => {
  const HEAD = `#version 300 es
precision highp float;
precision highp int;
in vec2 vP;               // y in [-1,1], x in [-aspect,aspect]
out vec4 o;
uniform float uT;
uniform vec2 uRes;
#define PI 3.14159265
#define sat(x) clamp(x,0.,1.)
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
const mat3 M3=mat3(0.,.8,.6,-.8,.36,-.48,-.6,-.48,.64);
float fbm(vec3 p,int n){float a=.5,s=0.;for(int i=0;i<n;i++){s+=a*vn(p);p=M3*p*2.03;a*=.5;}return s;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
`;

  // ---------------------------------------------------------------- le mur du studio
  const WALL = `
uniform sampler2D uText;
uniform vec3 uWallA,uInkA,uWallB,uInkB;
uniform vec3 uWave;        // centre + rayon de l'onde de chaleur
uniform vec4 uB;           // bille : cx, cy, rayon, présence de l'ombre
uniform float uKey;        // lumière du studio, 1 = allumée
float txt(vec2 p,float l){vec2 u=vec2(p.x*uRes.y/uRes.x,p.y)*.5+.5;
  if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)return 0.;return textureLod(uText,u,l).r;}
float waveK(vec2 p){float d=length(p-uWave.xy);return smoothstep(uWave.z+.004,uWave.z-.004,d);}
vec3 wallFlat(vec2 p,float l){float k=waveK(p),m=txt(p,l);
  vec3 a=mix(uWallA,uInkA,m),b=mix(uWallB,uInkB,m);return mix(a,b,k);}
vec3 wallGround(vec2 p){return mix(uWallA,uWallB,waveK(p));}
// lumière douce venant du haut à gauche
float keyLight(vec2 p){return 1.05-.11*length(p-vec2(-.7,.7))*.75;}
float ballShadow(vec2 p,float soft){vec2 c=uB.xy+vec2(.30,-.36)*uB.z;float d=length((p-c)*vec2(1.,1.04))/uB.z;
  return smoothstep(1.+soft,1.-soft*.85,d);}
`;

  // ---------------------------------------------------------------- givre, glace, eau
  const WATER = HEAD + WALL + `
uniform float uFrost,uWob,uBoil,uSteam,uClear,uShrink;
uniform vec3 uSteamCol;
vec3 env(vec3 d){
  vec3 g=mix(uWallA,uWallB,step(.01,uWave.z));
  vec3 c=g*(.35+.35*d.y)+.05;
  vec3 k=normalize(vec3(-.55,.62,.56));
  vec3 u=normalize(cross(vec3(0,1,0),k)),v=cross(k,u);
  float z=dot(d,k);vec2 q=vec2(dot(d,u),dot(d,v))/max(z,.001);
  float box=smoothstep(.46,.40,abs(q.x))*smoothstep(.62,.56,abs(q.y))*step(0.,z);
  box*=1.-.85*smoothstep(.028,.018,abs(q.x))-.0;                 // montant de la boîte à lumière
  float strip=smoothstep(.10,.05,abs(d.x-.86))*smoothstep(.75,.4,abs(d.y+.05));
  return c+uKey*(vec3(5.2,5.3,5.5)*box+vec3(1.6,1.7,1.8)*strip);}

// cristaux en plume : chaque cellule pousse dans sa direction
float feather(vec2 x,float sd){vec2 i=floor(x),f=fract(x);float d1=9.;float hh=0.;
  for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++){vec2 g=vec2(a,b);vec2 r=h22(i+g+sd);vec2 q=g+r-f;float d=dot(q,q);
    if(d<d1){d1=d;float an=h21(i+g+sd*3.1)*6.283;vec2 e=vec2(cos(an),sin(an));vec2 l=vec2(dot(q,e),dot(q,vec2(-e.y,e.x)));
      float barb=abs(fract((l.x+abs(l.y)*.85)*7.)-.5)*2.;float spine=smoothstep(.06,.0,abs(l.y));
      hh=(barb*.55+spine*.7)*(1.-.55*sqrt(d));}}
  return hh;}
float frostH(vec2 s){vec2 w=vec2(vn(vec3(s*3.1,1.)),vn(vec3(s*3.1,9.)))-.5;vec2 u=s+w*.30;
  float a=feather(u*3.4,1.7),c=feather(u*8.5+3.,5.2);float g=vn(vec3(s*46.,2.))*.6+vn(vec3(s*97.,5.))*.4;float m=smoothstep(.30,.70,fbm(vec3(s*2.3,3.),3));
  return mix(a*.50+c*.30,c*.42,m)*(.55+.9*g)+g*.42+.30*m;}

float modes(vec3 n,float t){
  return .50*sin(2.6*n.y+1.9*n.x+t*7.1)*cos(1.7*n.z+t*3.)
        +.32*sin(4.1*n.x-2.2*n.z-t*9.3)+.22*sin(5.3*n.y+3.*n.x+t*12.7);}

void bubble(int i,out vec3 c,out float r){float f=float(i);float a=h11(f*7.13+1.),b=h11(f*3.77+4.),d=h11(f*9.1+2.);
  float per=mix(1.5,.62,a);float ph=fract(uT/per+b);
  float ang=d*6.283+f*2.4;float rad=.78*sqrt(h11(f*5.3+.7));
  float y=mix(-.95,1.02,ph*ph*.55+ph*.45);
  r=mix(.028,.15,a*a)*(.35+.9*ph)*sat(uBoil*3.-b*1.6);
  float lim=sqrt(max(0.,1.-y*y))*.88;
  c=vec3(cos(ang),0.,sin(ang)*.8)*min(rad,lim);c.y=y;
  c.x+=.05*sin(uT*9.+f)*ph;}

vec3 refractWall(vec3 e,vec3 rd){          // de la sortie de la bille jusqu'au mur
  float D=2.35;float tz=(D+e.z)/max(-rd.z,.18);vec2 w=e.xy+rd.xy*tz;
  vec2 p=uB.xy+w*uB.z;vec3 c=wallFlat(p,1.2)*keyLight(clamp(p,vec2(-2.),vec2(2.)));
  return c*mix(1.,.80,ballShadow(p,.5)*.5);}

vec4 body(vec2 q,float px){                 // q : coordonnées unité de la bille
  if(dot(q,q)>1.33)return vec4(0.);
  float an=atan(q.y,q.x);vec3 rim=vec3(cos(an),sin(an),0.);
  float amp=uWob;
  float s2=1.+amp*modes(rim,uT);
  float fr=uFrost;
  vec2 fdir=normalize(q+1e-5)*(PI*.5);
  float fs=fr>.001?frostH(fdir)*.022*fr:0.;
  s2+=fs;
  float rr=length(q)/s2;
  float cov=smoothstep(1.+px,1.-px,rr);
  if(cov<=0.)return vec4(0.);
  vec2 qq=q/s2;float z=sqrt(max(0.,1.-min(dot(qq,qq),.9995)));
  vec3 n=vec3(qq,z);
  vec3 n0=n;
  // ondulations de surface
  if(amp>0.){float e=.03;float m0=modes(n,uT);
    vec3 g=vec3(modes(n+vec3(e,0,0),uT)-m0,modes(n+vec3(0,e,0),uT)-m0,modes(n+vec3(0,0,e),uT)-m0)/e;
    g-=n*dot(g,n);n=normalize(n-g*amp*1.5);}
  if(uBoil>0.){vec3 b=n0*5.5+vec3(0.,-uT*3.2,uT);float e=.12;float m0=vn(b);
    vec3 g=vec3(vn(b+vec3(e,0,0))-m0,vn(b+vec3(0,e,0))-m0,vn(b+vec3(0,0,e))-m0)/e;
    g-=n0*dot(g,n0);n=normalize(n-g*.17*uBoil);}
  if(uClear<1.){vec3 b=n0*3.1;float e=.1;float m0=fbm(b,2);                 // glace encore bosselée
    vec3 g=vec3(fbm(b+vec3(e,0,0),2)-m0,fbm(b+vec3(0,e,0),2)-m0,fbm(b+vec3(0,0,e),2)-m0)/e;
    g-=n0*dot(g,n0);n=normalize(n-g*.28*(1.-uClear));}
  vec3 V=vec3(0,0,-1);
  vec3 col=vec3(.62,.72,.78);
  if(fr<.999){col=vec3(0.);
  vec3 ior=mix(vec3(1.300,1.31,1.322),vec3(1.325,1.335,1.348),uClear);
  vec3 rdG=vec3(0.);vec3 exG=vec3(0.);
  for(int k=0;k<3;k++){vec3 rd=refract(V,n,1./ior[k]);
    float tt=-2.*dot(n0,rd);vec3 e=n0+rd*tt;vec3 ne=-normalize(e);
    vec3 r2=refract(rd,ne,ior[k]);if(dot(r2,r2)<.01)r2=reflect(rd,ne);
    if(k==1){rdG=rd;exG=e;}
    vec3 c;if(r2.z<-.12)c=refractWall(e,r2);else c=env(r2)*.55;
    col[k]=c[k];}
  float path=length(exG-n0);
  vec3 absorb=exp(-path*mix(vec3(.16,.05,.03),vec3(.10,.035,.02),uClear));
  col*=absorb;
  // fissures et bulles gelées à l'intérieur de la glace
  float ice=1.-uClear;
  if(ice>.001){for(int i=0;i<4;i++){float f=float(i);vec3 pn=normalize(h33(vec3(f,3.,8.))-.5);float off=(h11(f+2.)-.5)*.7;
      float tt=(off-dot(n0,pn))/dot(rdG,pn);if(tt<0.||tt>path)continue;vec3 h=n0+rdG*tt;
      vec3 a=normalize(cross(pn,vec3(.3,1.,.2)));vec2 u=vec2(dot(h,a),dot(h,cross(pn,a)));
      float ed=length(u)-(.42+.35*vn(vec3(u*2.4,f)));float sheet=smoothstep(.02,-.05,ed);
      float vein=pow(1.-abs(2.*vn(vec3(u*5.,f*7.))-1.),7.);
      float gl=pow(abs(dot(pn,normalize(vec3(-.4,.5,.75)))),6.);
      col=mix(col,vec3(1.1,1.2,1.25),ice*sheet*(.10+.42*vein+.35*gl*vn(vec3(u*9.,f))));}
  }
  // bulles de vapeur
  if(uBoil>0.){float best=1e9;vec3 bc=vec3(0.);float br=0.;
    for(int i=0;i<46;i++){vec3 c;float r;bubble(i,c,r);if(r<.004)continue;vec3 oc=n0-c;float b=dot(oc,rdG);float cc=dot(oc,oc)-r*r;float d=b*b-cc;
      if(d>0.){float tt=-b-sqrt(d);if(tt>0.&&tt<best){best=tt;bc=c;br=r;}}}
    if(best<1e8){vec3 h=n0+rdG*best;vec3 m=normalize(h-bc);float k=1.-sat(dot(-rdG,m));
      vec3 rf=reflect(rdG,m);vec3 refl=env(rf)*.9;
      float ring=smoothstep(.30,.62,k);
      vec3 inside=col*1.12+.02;
      vec3 bb=mix(inside,refl*.55+col*.25,ring);
      bb*=1.-.55*smoothstep(.55,.95,k);
      vec3 hl=normalize(vec3(-.5,.6,.62));bb+=vec3(2.2)*pow(sat(dot(m,hl)),60.);
      col=bb;}}
  float F=.02+.98*pow(1.-sat(n.z),5.);
  vec3 R=reflect(V,n);
  col=col*(1.-F)+env(R)*F*.9;
  // reflet direct de la boîte à lumière, bien net
  vec3 er=env(R);float lum=max(er.r-1.2,0.);col+=vec3(.16)*lum*(uClear*.8+.35);
  col*=1.-.32*smoothstep(.86,1.,rr);}
  // givre
  if(fr>.001){vec2 s=n0.xy*(acos(min(n0.z,.9999))/max(length(n0.xy),1e-4));
    float h0=frostH(s);float e=.012;vec2 g=vec2(frostH(s+vec2(e,0.))-h0,frostH(s+vec2(0.,e))-h0)/e;
    vec3 nf=normalize(n0-vec3(g*.034,0.));
    vec3 L=normalize(vec3(-.55,.62,.56));float df=dot(nf,L)*.62+.38;
    vec3 shade=mix(vec3(.10,.24,.36),vec3(.93,.97,1.0),smoothstep(-.12,.92,df));
    shade*=.70+.42*h0;
    float gc=h21(floor(s*95.));vec3 gn=normalize(n0+(h33(vec3(floor(s*95.),1.))-.5)*1.1);
    float gl=pow(sat(dot(reflect(V,gn),L)),40.)*step(.72,gc);shade+=vec3(1.5)*gl;
    shade+=vec3(.20,.30,.38)*pow(1.-n0.z,2.5);
    float thin=smoothstep(.62,.18,h0);shade=mix(shade,shade*vec3(.52,.74,.90)+.25*col,thin*.62);
    float th=fbm(vec3(s*2.1,4.),4)*.72+.30*h0*.5+.22*(.5+.5*n0.y);
    float m=smoothstep(th-.05,th+.05,fr*1.25);
    float lip=smoothstep(.16,.0,abs(fr*1.25-th))*step(fr,.985);
    col=mix(col,shade,m);col+=vec3(.35)*lip*pow(sat(dot(normalize(n0-vec3(g*.1,0.)),normalize(L+vec3(0,0,1)))),24.);}
  return vec4(col,cov);}

vec2 steamD(vec2 p){                       // vapeur montante
  vec2 q=(p-uB.xy)/max(uB.z,.25);
  float t=uT;vec3 b=vec3(q*vec2(1.5,1.0)-vec2(0.,t*1.35),t*.35);
  float w=fbm(b*.8+7.,3);float n=fbm(b+vec3(1.9*w,1.4*w,0.),5);
  float col=exp(-pow(abs(q.x)/(.55+.42*max(q.y,0.)),2.))*smoothstep(-.35,.9,q.y)*smoothstep(3.6,1.2,q.y);
  float wisps=smoothstep(.40,.78,n)*col;
  float flood=smoothstep(1.05-uSteam*1.12,1.35-uSteam*1.12,n*.9+.35*exp(-dot(q,q)*.18));
  return vec2(sat(max(wisps*sat(uSteam*3.)*.85,flood*smoothstep(.25,.6,uSteam))),n*.7+w*.5);}

void main(){
  vec2 p=vP;float px=2./uRes.y/uB.z*1.1;
  vec3 col=wallFlat(p,0.)*mix(1.,keyLight(p),1.);
  // ombre : opaque sous le givre, claire avec caustique sous l'eau
  float sh=ballShadow(p,mix(.42,.30,1.-uFrost));
  float sol=mix(.40,.62,uFrost)*uB.w;
  vec3 g=wallGround(p);
  col*=mix(vec3(1.),mix(pow(max(g,vec3(.02)),vec3(.38))*.72,vec3(.62,.70,.76),uFrost),sh*sol);
  if(uFrost<1.){vec2 cc=uB.xy+vec2(.40,-.48)*uB.z;vec2 d=(p-cc)/uB.z;d=rot(-.88)*d;
    float w=.10*sin(uT*5.+d.y*7.)*uWob*8.;
    float c1=exp(-pow((length(d*vec2(1.5,1.))-.42-w)/.10,2.))*smoothstep(-.35,.45,d.x);
    float c2=exp(-dot(d-vec2(.10+w,0.),d-vec2(.10+w,0.))*22.);
    col+=(g+.12)*(c1*.55+c2*.75)*(1.-uFrost)*uB.w*uKey;}
  vec4 b=body((p-uB.xy)/uB.z,px);
  col=mix(col,b.rgb,b.a*(1.-uShrink));
  // gouttes éjectées
  if(uBoil>0.)for(int i=0;i<14;i++){float f=float(i);float per=.55+.5*h11(f+3.);float ph=fract(uT/per+h11(f*2.3));float cyc=floor(uT/per+h11(f*2.3));
    float a=(h11(f*1.7+cyc*3.1)-.5)*1.5;float v=1.5+1.3*h11(f*4.1+cyc);float tt=ph*per;
    vec2 c=uB.xy+uB.z*(vec2(sin(a),cos(a))*(.98+v*tt)-vec2(0.,2.9*tt*tt));float r=uB.z*(.016+.034*h11(f*8.+cyc))*sat(uBoil*2.-.6);
    vec2 d=(p-c)/r;float l=length(d);if(l<1.05){vec3 dd=wallFlat(c-d*r*2.2,2.)*.95;dd=mix(dd,dd*.45,smoothstep(.55,1.,l));
      dd+=vec3(1.7)*smoothstep(.32,.12,length(d-vec2(-.32,.38)));col=mix(col,dd,smoothstep(1.05,.92,l));}}
  if(uSteam>0.){vec2 s=steamD(p);vec3 sh=mix(vec3(.66,.47,.42),vec3(1.),smoothstep(.36,.74,s.y));col=mix(col,uSteamCol*sh*(.92+.1*p.y),s.x);}
  o=vec4(col,1.);}
`;

  // ---------------------------------------------------------------- fer en fusion
  const IRON = HEAD + WALL + `
uniform float uHeat,uDrip,uSteam,uFlash;
vec3 heat(float x){x=max(x,0.);
  vec3 a=vec3(.018,.012,.012),b=vec3(.30,.012,.004),c=vec3(1.35,.13,.012),d=vec3(3.0,.80,.07),e=vec3(5.2,2.9,.85);
  vec3 r=mix(a,b,smoothstep(.10,.32,x));r=mix(r,c,smoothstep(.30,.55,x));r=mix(r,d,smoothstep(.52,.80,x));return mix(r,e,smoothstep(.78,1.12,x));}
float sm(float a,float b,float k){float h=sat(.5+.5*(b-a)/k);return mix(b,a,h)-k*h*(1.-h);}
void drip(int i,out vec3 c,out float r,out float st){float f=float(i);float per=1.15+.5*h11(f+5.);float s=(uT-13.1)/per+h11(f*3.3+1.);
  float ph=fract(s);float cy=floor(s);float tt=ph*per;
  r=(.15+.12*h11(f*1.9+cy))*uDrip;c.x=(h11(f*2.7+cy*1.3)-.5)*1.0;c.z=(h11(f*6.1+cy)-.3)*.5;
  float hold=.55;float y0=-sqrt(max(.05,1.-c.x*c.x-c.z*c.z))+.10;
  float cr=min(tt,hold);float y=y0-.42*cr*cr/(hold*hold);float ff=max(tt-hold,0.);
  y-=.9*ff+4.6*ff*ff;c.y=y;st=ff;r*=smoothstep(0.,.25,tt);}
float map(vec3 q){float w=.008*uDrip*(sin(q.y*5.+uT*5.)+sin(q.x*6.-uT*4.));
  float d=length(q*vec3(1.,1.-.03*uDrip,1.))-1.-w;
  if(uDrip>0.)for(int i=0;i<6;i++){vec3 c;float r,st;drip(i,c,r,st);vec3 e=q-c;float ln=.10+st*.55;e.y-=clamp(e.y,0.,ln);
    d=sm(d,length(e)-r*(1.-.35*sat(e.y)),.16);}
  return d;}
void main(){
  vec2 p=vP;vec2 q=(p-uB.xy)/uB.z;
  vec3 lc=heat(uHeat*.92);
  // le mur n'est éclairé que par la bille
  float d2=dot(p-uB.xy,p-uB.xy);float hh=uB.z*1.25;
  float E=uB.z*uB.z*hh/pow(d2+hh*hh,1.5)*2.3;
  float fl=1.+.05*sin(uT*31.)*sin(uT*17.3)*uDrip;
  float m=txt(p,0.);
  vec3 alb=mix(uWallB,uInkB,m);
  vec3 col=alb*(lc*E*fl*.62+vec3(.030,.032,.040)*1.4+uKey*keyLight(p));
  col+=alb*m*(.07+.10*uHeat)*vec3(1.,.62,.45);
  // bille : lancer de sphères borné
  if(abs(q.x)<1.25&&q.y<1.15){
    float z=1.3;float hit=0.;vec3 h;float md=1e9;
    for(int i=0;i<44;i++){h=vec3(q,z);float d=map(h);md=min(md,d);if(d<.004){hit=1.;break;}z-=d*.9;if(z<-1.2)break;}
    if(hit>.5){float e=.012;vec3 n=normalize(vec3(map(h+vec3(e,0,0))-map(h-vec3(e,0,0)),map(h+vec3(0,e,0))-map(h-vec3(0,e,0)),map(h+vec3(0,0,e))-map(h-vec3(0,0,e))));
      float flow=uT*.34*uDrip;
      vec3 s=h*vec3(1.7,1.25,1.7)+vec3(0.,flow,0.);
      float w=fbm(s*1.1+3.,3);float cr=fbm(s*1.6+vec3(w*1.8),5);
      float plate=smoothstep(.43,.56,cr+.06*(1.-uHeat)-.20*sat(uHeat-.85));       // laitier plus froid qui flotte
      float seam=smoothstep(.06,.0,abs(cr-.44));
      float x=uHeat*(1.06-.52*plate*sat(1.55-uHeat))+.10*seam*uHeat+.10*(w-.5);
      x-=.20*(1.-sat(n.z))*uHeat;x+=.10*sat(-n.y)*uDrip;
      vec3 c=heat(x);
      vec3 R=reflect(vec3(0,0,-1),n);
      float ks=smoothstep(.972,.985,R.x*-.62+R.y*.50+R.z*.60);
      float rim=pow(1.-sat(n.z),3.)*smoothstep(.0,.8,n.x*.8+n.y*.5);
      c+=vec3(.75,.66,.60)*(ks*.45+rim*.22)*(1.15-uHeat);
      c+=vec3(.05,.055,.065)*(n.y*.5+.5)*(1.1-uHeat);
      float a=smoothstep(.0,.0,md);col=mix(col,c,1.-a*0.);
    }else{float px=2.5/uRes.y/uB.z;col=mix(col,heat(uHeat*.86),smoothstep(px*1.6,0.,md));}
  }
  // vapeur éclairée de l'intérieur
  if(uSteam>0.){vec3 b=vec3(q*vec2(.9,.75)-vec2(0.,uT*1.0),uT*.35);float w=fbm(b*.8+7.,3);float n=fbm(b+vec3(1.9*w,1.4*w,0.),5);
    float s=smoothstep(1.02-uSteam*1.05,1.40-uSteam*1.05,n*.95+.30);
    vec3 sc=uWallA*uKey*.8+(lc*1.1+vec3(.02))*exp(-dot(q,q)*.55)+vec3(.012,.011,.012);
    col=mix(col,sc*(.10+2.6*smoothstep(.25,.85,n)),s);}
  // éclatement en étoile
  col+=uFlash*heat(1.15)*exp(-dot(q,q)*mix(3.,.12,uFlash));
  o=vec4(col,1.);}
`;

  // ---------------------------------------------------------------- étoile
  const SUN = HEAD + `
uniform sampler2D uText;uniform vec3 uC;uniform float uDive,uSpot;
float txt(vec2 p,float l){vec2 u=vec2(p.x*uRes.y/uRes.x,p.y)*.5+.5;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)return 0.;return textureLod(uText,u,l).r;}
vec3 ramp(float x){vec3 a=vec3(.055,.005,.002),b=vec3(.62,.050,.006),c=vec3(1.75,.40,.020),d=vec3(3.2,1.55,.16),e=vec3(5.,3.9,1.7);
  vec3 r=mix(a,b,smoothstep(0.,.28,x));r=mix(r,c,smoothstep(.24,.55,x));r=mix(r,d,smoothstep(.5,.80,x));return mix(r,e,smoothstep(.80,1.15,x));}
vec2 vor(vec3 x){vec3 i=floor(x),f=fract(x);float a=9.,b=9.;for(int k=-1;k<=1;k++)for(int j=-1;j<=1;j++)for(int l=-1;l<=1;l++){vec3 g=vec3(l,j,k);
  vec3 r=g+h33(i+g)-f;float d=dot(r,r);if(d<a){b=a;a=d;}else b=min(b,d);}return sqrt(vec2(a,b));}
void main(){
  vec2 p=vP;vec2 q=(p-uC.xy)/uC.z;float r=length(q);float t=uT;
  float px=2./uRes.y/uC.z;
  vec3 col=vec3(.012,.002,.002);
  float an=atan(q.y,q.x);
  if(r>1.-px*2.){ // couronne et protubérances
    float h=r-1.;vec2 e=vec2(cos(an),sin(an));
    float fil=fbm(vec3(e*7.+vec2(0.),h*2.6-t*.55),5);float fil2=fbm(vec3(e*22.,h*7.-t*1.1),3);
    float cor=exp(-h*7.5)*(.35+1.1*fil*fil2*2.2)+exp(-h*2.0)*.22*smoothstep(.35,.75,fil);
    col+=vec3(1.7,.30,.030)*cor*.85;
    float ch=exp(-h*70.)*(.6+.9*fil2);col+=vec3(3.,.75,.10)*ch;
    for(int i=0;i<6;i++){float f=float(i);float a0=.35+f*.52+.22*sin(f*3.7);float da=(an-a0);da=mod(da+PI,2.*PI)-PI;
      float w=.055+.075*h11(f+1.3);float H=(.07+.17*h11(f*2.9+.4))*(.85+.15*sin(t*.9+f*2.));
      vec2 l=vec2(da*1.,h);float rr=length(l/vec2(w,H));
      float wv=.55*(fbm(vec3(l*13.,t*.55+f*5.),4)-.5);
      for(int s=0;s<4;s++){float R=1.-.17*float(s)+wv;float ln=pow(smoothstep(.13,.0,abs(rr-R)),1.6)*smoothstep(.25,.62,fbm(vec3(l*34.,t*.9+f),3));
        float fl=.35+.9*vn(vec3(atan(l.y/H,l.x/w)*7.-t*(3.+f*.4)*(mod(f,2.)*2.-1.),float(s)*3.,f));
        col+=vec3(2.7,.52,.045)*ln*fl*step(0.,h)*.75;}}
  }
  if(r<1.+px*2.){
    vec2 qq=q*min(1.,.9995/max(r,1e-4));float z=sqrt(max(0.,1.-dot(qq,qq)));vec3 n=vec3(qq,z);
    // texte plaqué sur la sphère
    vec2 bul=q*(acos(min(z,.9999))/max(length(q),1e-4));vec2 tp=uC.xy+mix(q,bul,.42)*uC.z*.94;
    float ca=t*.045;vec3 s=n;s.xz=rot(ca)*s.xz;
    vec3 wv=vec3(fbm(s*4.+t*.12,3),fbm(s*4.+9.-t*.1,3),fbm(s*4.+21.,3))-.45;
    float m=txt(tp,0.);
    float b1=txt(tp,4.6),b2=txt(tp,5.8);
    float e=.03;vec2 gr=vec2(txt(tp+vec2(e,0),5.)-txt(tp-vec2(e,0),5.),txt(tp+vec2(0,e),5.)-txt(tp-vec2(0,e),5.));
    float gs=min(uC.z,2.6);
    float fz=clamp(16.*gs,18.,40.);
    vec3 w2=vec3(vn(s*fz*.9+t*.4),vn(s*fz*.9+31.),vn(s*fz*.9+57.))-.5;vec2 v=vor(s*fz+wv*5.+w2*1.1+vec3(0.,0.,t*.55));float gran=smoothstep(-.02,.50,v.y-v.x);float core=1.-smoothstep(.0,.75,v.x);
    float big=fbm(s*3.2+wv*1.4+vec3(t*.05),4);
    float x=.44+.20*gran+.13*core+.62*(big-.47)+.10*(vn(s*fz*2.7+t*.8)-.5);
    float fac=smoothstep(.60,.72,fbm(s*6.+wv*3.,4));x+=.26*fac;
    // tache solaire : ombre + pénombre filamenteuse
    vec2 gd=normalize(gr+1e-5);vec2 fc=vec2(dot(tp,vec2(-gd.y,gd.x))*46.,dot(tp,gd)*7.+t*.6);
    float fil=vn(vec3(fc,3.))*.6+vn(vec3(fc*2.1,8.))*.4;
    float pen=smoothstep(.02,.42,b1*.75+b2*.55+(fil-.5)*.34);
    x=mix(x,.20+.34*fil,pen*uSpot*.92);
    float um=smoothstep(.35,.62,m+(vn(vec3(tp*60.,t*.4))-.5)*.10);
    x=mix(x,-.02+.05*fil,um*uSpot);
    x*=1.;float mu=z;x-=.40*pow(1.-mu,1.7)*(1.-um*uSpot);
    vec3 c=ramp(x);c+=vec3(1.4,.30,.03)*pow(1.-mu,5.)*.8;
    col=mix(col,c,smoothstep(1.+px*1.5,1.-px*1.5,r));
  }
  col=mix(col,vec3(3.4,3.5,4.6),uDive);
  o=vec4(col,1.);}
`;

  // ---------------------------------------------------------------- trou noir + point final
  const HOLE = HEAD + WALL + `
uniform vec4 uH;            // centre, rayon de l'ombre, rayon d'Einstein
uniform float uFall,uSwirl,uDot,uDotHeat,uSquash;
uniform vec3 uPaper,uPInk;
vec3 heat(float x){vec3 b=vec3(.78,.030,.006),c=vec3(1.0,.070,.018),d=vec3(1.7,.55,.06),e=vec3(3.2,2.4,1.2);
  vec3 r=mix(b,c,smoothstep(0.,.3,x));r=mix(r,d,smoothstep(.3,.65,x));return mix(r,e,smoothstep(.65,1.,x));}
vec3 paper(vec2 p,out float a){
  vec2 b=vec2(1.98,1.16);vec2 e=abs(p)-b;float d=max(e.x,e.y);a=smoothstep(.004,-.004,d);
  return mix(uPaper,uPInk,txt(p,0.));}
void main(){
  vec2 p=vP;
  vec3 col=wallFlat(p,0.)*keyLight(p);
  if(uH.w>0.||uH.z>0.||uFall<90.){
    vec3 acc=vec3(0.);float aa=0.;float shA=0.;
    const int N=4;
    for(int i=0;i<N;i++){vec2 j=(vec2(float(i&1),float(i>>1))-.5)*.9/uRes.y;
      vec2 v=p+j-uH.xy;float r=length(v);float R=max(r,1e-4);
      float be=R-uH.w*uH.w/R;                          // lentille ponctuelle
      float src=sign(be)*sqrt(be*be+uFall);            // matière déjà tombée
      float sw=uSwirl*exp(-R*1.15)/(R+.18);
      vec2 dir=rot(sw)*(v/R);vec2 s=uH.xy+dir*src;
      float a;vec3 c=paper(s,a);
      float dop=1.+.0*dir.x;c*=dop;
      // décalage vers le rouge près de l'horizon
      float red=smoothstep(uH.z*1.75,uH.z*1.0,R)*step(.001,uH.z);c*=mix(vec3(1.),vec3(.75,.16,.02),red*.9);
      float sh=smoothstep(uH.z-1.5/uRes.y,uH.z+1.5/uRes.y,R);c*=sh;a=max(a,1.-sh);
      acc+=c*a;aa+=a;}
    acc/=max(aa,1e-4);aa/=float(N);
    col=mix(col,acc,aa);
    float ring=exp(-pow((length(p-uH.xy)-uH.z*1.035)/(.0065+uH.z*.012),2.))*step(.01,uH.z);
    col+=vec3(3.6,2.4,1.0)*ring;
  }
  if(uDot>0.){                                         // la bille redevenue point
    vec2 q=(p-uB.xy)/vec2(uB.z*(1.+uSquash),uB.z*(1.-uSquash));float r=length(q);
    vec2 sc=p-(uB.xy+vec2(.35,-.42)*uB.z);float sh=smoothstep(1.7,.4,length(sc)/uB.z);
    col*=1.-.38*sh*uDot*vec3(.9,.8,.7);
    col+=heat(uDotHeat)*uDotHeat*.10*exp(-dot(p-uB.xy,p-uB.xy)/(uB.z*uB.z*9.));
    float pxx=2./uRes.y/uB.z;float cv=smoothstep(1.+pxx,1.-pxx,r);
    float z=sqrt(max(0.,1.-min(r*r,1.)));vec3 n=vec3(q,z);float df=.62+.5*dot(n,normalize(vec3(-.55,.62,.56)));
    vec3 c=mix(vec3(.86,.050,.012)*df,heat(uDotHeat),sat(uDotHeat*1.4));
    c+=vec3(1.5)*smoothstep(.955,.985,dot(reflect(vec3(0,0,-1),n),normalize(vec3(-.55,.62,.56))))*(1.-uDotHeat*.7);
    col=mix(col,c,cv*uDot);
    vec2 w=(p-uB.xy)/uB.z;                              // filet de vapeur
    float st=uDot*smoothstep(.10,.60,uDotHeat);
    if(st>0.){float y=w.y-1.;float sx=.55*sin(y*.55-uT*2.4)*smoothstep(0.,6.,y)*1.6+.5*(vn(vec3(y*.5-uT*1.6,2.,uT*.3))-.5)*smoothstep(0.,3.,y)*2.;
      float wd=.20+.16*y;float sD=exp(-pow((w.x-sx)/max(wd,.05),2.))*smoothstep(0.,1.2,y)*smoothstep(11.,3.,y);
      col=mix(col,vec3(.98),sD*.34*st);}
  }
  o=vec4(col,1.);}
`;

  // ---------------------------------------------------------------- fond uni + texte (cœur, collision)
  const FLAT = HEAD + WALL + `
uniform float uText01;uniform vec4 uShock;
void main(){vec2 p=vP;vec2 d=p-uShock.xy;float r=length(d);
  float w=uShock.w*exp(-pow((r-uShock.z)/.07,2.));vec2 pp=p-d/max(r,1e-3)*w*.12;
  vec3 g=wallGround(pp);vec3 c=mix(g,mix(uInkA,uInkB,waveK(pp)),txt(pp,0.)*uText01);
  c*=mix(1.,keyLight(p),.8);c*=1.+.35*w;o=vec4(c,1.);}
`;

  // ---------------------------------------------------------------- protons (sphères imposteurs)
  const PROTON_VS = `#version 300 es
precision highp float;precision highp int;
uniform float uT,uAsp,uZ,uSpeed,uClearOut,uSpread;uniform int uMode;uniform vec4 uPair;
out vec2 vq;out float vz,vR,vSeed;out vec2 vStretch;
float h(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
void main(){int id=gl_InstanceID;float f=float(id);vec2 c=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;
  vec3 P;float R;vStretch=vec2(1.);
  if(uMode==0){
    vec3 s=vec3(h(f*1.37+.5),h(f*2.71+1.5),h(f*3.93+2.5));float D=26.;
    float z=mod(s.z*D-uZ,D);                                      // distance devant la caméra
    P=vec3((s.x-.5)*17.*uAsp*.62,(s.y-.5)*17.,z);
    float k=.12;P+=k*vec3(sin(uT*41.+f*1.7),cos(uT*37.+f*2.9),sin(uT*33.+f*4.1));
    float l=length(P.xy);P.xy*=1.+uClearOut*22./(l+.4);
    P.xy*=mix(1.,(l+.95)/max(l,.05),smoothstep(6.,1.,z)*step(l,2.6));   // jamais dans l'objectif
    R=mix(.40,.60,h(f*5.1));
    float sy=P.y*1.9/max(z,.5);float nb=smoothstep(4.4,2.6,z)*smoothstep(-1.5,-.9,sy)*smoothstep(.15,-.25,sy);P.y-=nb*1.5;
    vSeed=h(f*7.7);
  }else{float sg=id==0?-1.:1.;P=vec3(sg*uPair.x,sg*uPair.y,uPair.z);R=uPair.w;vStretch=vec2(uSpread,1.);vSeed=.5;}
  float F=1.9;float z=max(P.z,.02);vec2 sc=P.xy*F/z;float rs=R*F/z;
  if(P.z<.7||rs>1.5){gl_Position=vec4(9.,9.,9.,1.);return;}
  vq=c*1.04;vz=z;vR=R;
  vec2 q=sc+vq*rs*vStretch;gl_Position=vec4(q.x/uAsp,q.y,z/30.*2.-1.,1.);}
`;
  const PROTON_FS = `#version 300 es
precision highp float;in vec2 vq;in float vz,vR,vSeed;in vec2 vStretch;out vec4 o;
uniform vec3 uFog;uniform float uT,uHot;
void main(){float r2=dot(vq,vq);if(r2>1.)discard;float z=sqrt(1.-r2);vec3 n=vec3(vq,z);
  gl_FragDepth=(vz-z*vR)/30.;
  vec3 L=normalize(vec3(-.55,.62,.56));float d=dot(n,L)*.5+.5;
  vec3 deep=vec3(.006,.012,.20),mid=vec3(.075,.13,.80),hot=vec3(.62,.72,1.02);
  vec3 c=mix(deep,mid,smoothstep(.05,.58,d));c=mix(c,hot,smoothstep(.50,1.0,d));
  float fl=step(.80,vSeed)*pow(.5+.5*sin(uT*6.283+vSeed*190.),2.);                 // fusion : quelques protons s'embrasent
  c=mix(c,mix(vec3(1.15,.62,.12),vec3(1.75,1.45,.62),smoothstep(.15,.95,z*.6+d*.4)),fl*smoothstep(1.6,3.2,vz));c=mix(c,vec3(1.1,1.1,1.15),uHot);
  vec3 R=reflect(vec3(0,0,-1),n);c+=vec3(.8)*smoothstep(.950,.975,dot(R,L));
  c+=vec3(.20,.28,.85)*pow(1.-z,3.)*.6;
  float fog=1.-exp(-max(vz-4.,0.)*.12);c=mix(c,uFog,fog);
  o=vec4(c,1.);}
`;

  // ---------------------------------------------------------------- traces de chambre à bulles
  const TRACK_VS = `#version 300 es
precision highp float;precision highp int;
uniform float uT,uAsp,uAge,uYaw,uZoom,uPts,uOut;uniform vec2 uCtr;
out vec2 vq;out float vA,vK;
float h(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
vec2 cx(vec2 a,vec2 b){return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}
void main(){int id=gl_InstanceID;int np=int(uPts);int tr=id/np;float s=(float(id%np)+h(float(id)*.77)*.9)/uPts;
  float f=float(tr);vec2 c=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;
  float a=h(f*3.1+.3)*6.2832;float e=pow(h(f*1.9+.8),2.2);            // énergie
  float sg=h(f*7.3)<.5?-1.:1.;
  float w=mix(15.,.22,sqrt(e))*sg;float k=mix(2.6,.10,e);float A=mix(.20,7.0,e*e+.05*h(f*4.));
  vec2 z=vec2(-k,w);vec2 ex=exp(z.x*s)*vec2(cos(z.y*s),sin(z.y*s))-vec2(1.,0.);
  vec2 d=vec2(cos(a),sin(a));vec2 A0=cx(d,vec2(z.x,-z.y)/dot(z,z))*length(z)*A;
  vec2 q=cx(A0,ex);float pz=(h(f*5.7)-.5)*3.2*A*s*.55;
  float t0=0.;vec3 P=vec3(q,pz);
  if(h(f*11.3)<.20){vec2 b=vec2(cos(f*1.3),sin(f*1.3))*(.35+.75*h(f*2.2));P.xy=b+P.xy*.65;t0=.10+.10*length(b);}   // désintégrations secondaires « V »
  float cy=cos(uYaw),sy=sin(uYaw);P=vec3(P.x*cy+P.z*sy,P.y,-P.x*sy+P.z*cy);
  float ti=.5*uYaw;P.yz=mat2(cos(ti),sin(ti),-sin(ti),cos(ti))*P.yz;
  float pr=3.4/(3.4+P.z*.6);vec2 sc=uCtr+P.xy*pr*uZoom*(1.+uOut*3.);
  float head=1.-exp(-max(uAge-t0,0.)*mix(1.6,5.5,e));
  float vis=step(s,head*1.02);
  float sz=mix(.0021,.0052,h(float(id)*1.31))*mix(1.25,.85,e)*pr;sz*=1.+1.6*smoothstep(.05,.0,head*1.02-s);
  vK=h(f*13.7);vA=vis;vq=c;vec2 cb=abs(sc-vec2(-1.21,.70))-vec2(.44,.13);float cd=max(cb.x,cb.y);if(cd<.10*h(float(id)*3.3))vis=0.;
  if(vis<.5||P.z<-4.5){gl_Position=vec4(9.);return;}
  vec2 g=sc+c*sz*1.25;gl_Position=vec4(g.x/uAsp,g.y,0.,1.);}
`;
  const TRACK_FS = `#version 300 es
precision highp float;in vec2 vq;in float vA,vK;out vec4 o;uniform vec3 uI1,uI2;uniform float uFade;
void main(){float r=length(vq);float a=smoothstep(1.,.62,r);if(a<=0.)discard;vec3 c=vK<.16?uI2:uI1;o=vec4(c,a*.94*uFade);}
`;

  // ---------------------------------------------------------------- étincelles
  const SPARK_VS = `#version 300 es
precision highp float;precision highp int;uniform float uT,uAsp,uRate,uT0,uBurst;uniform vec4 uB;out vec2 vq;out float vL;
float h(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
void main(){float f=float(gl_InstanceID);vec2 c=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;
  float per=.55+.7*h(f*1.1);float s=(uT-uT0)/per+h(f*2.3);float cy=floor(s);float tt=fract(s)*per;
  float born=(cy-h(f*2.3))*per;float on=step(0.,born)*step(h(f*9.1+cy*.37),uRate);
  float a=h(f*3.7+cy*1.7)*6.2832;float v=(.6+2.6*pow(h(f*4.9+cy*2.3),2.))*(1.+uBurst*2.);
  vec2 d=vec2(cos(a),sin(a));vec2 p0=uB.xy+d*uB.z*.96;vec2 vel=d*v+vec2(0.,.55);vec2 g=vec2(0.,-2.6);
  vec2 P=p0+vel*tt+.5*g*tt*tt;vec2 vv=vel+g*tt;float sp=length(vv);vec2 e=vv/max(sp,1e-3);vec2 n=vec2(-e.y,e.x);
  float life=1.-tt/per;vL=life*on;vq=c;float w=.0030*(.5+h(f*6.1));float L=sp*.011+w;
  if(on<.5){gl_Position=vec4(9.);return;}
  vec2 q=P+e*c.x*L+n*c.y*w*1.5;gl_Position=vec4(q.x/uAsp,q.y,0.,1.);}
`;
  const SPARK_FS = `#version 300 es
precision highp float;in vec2 vq;in float vL;out vec4 o;
void main(){float a=smoothstep(1.,.2,abs(vq.y))*smoothstep(1.,.5,abs(vq.x));vec3 c=mix(vec3(2.2,.28,.02),vec3(5.5,3.2,1.),smoothstep(.2,.9,vL));o=vec4(c*a*smoothstep(0.,.25,vL),1.);}
`;

  // ---------------------------------------------------------------- finition : flou de caméra, halo mesuré, grain
  const POST = HEAD + `
uniform sampler2D uS;uniform float uBloom,uBT,uTone,uGrain,uVig,uZoomB,uSeed;uniform vec2 uZC,uDirB;uniform float uCa;
vec3 S(vec2 u){return textureLod(uS,clamp(u,vec2(.001),vec2(.999)),0.).rgb;}
vec3 tone(vec3 x){return (x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);}
void main(){vec2 u=gl_FragCoord.xy/uRes;vec3 c;
  if(uZoomB>.0015||dot(uDirB,uDirB)>1e-7){c=vec3(0.);float j=h21(gl_FragCoord.xy+.5);const int N=22;
    for(int i=0;i<N;i++){float k=(float(i)+j)/float(N)-.5;c+=S(u+(u-uZC)*k*uZoomB+uDirB*k);}c/=float(N);}
  else c=S(u);
  if(uCa>0.){vec2 d=(u-.5)*uCa;c.r=mix(c.r,S(u+d).r,.9);c.b=mix(c.b,S(u-d).b,.9);}
  if(uBloom>0.){vec3 b=vec3(0.);for(int l=3;l<=7;l++){float s=exp2(float(l))/uRes.y;vec3 a=vec3(0.);
      a+=textureLod(uS,u+vec2(s,0.)*.5,float(l)).rgb+textureLod(uS,u-vec2(s,0.)*.5,float(l)).rgb+textureLod(uS,u+vec2(0.,s)*.5,float(l)).rgb+textureLod(uS,u-vec2(0.,s)*.5,float(l)).rgb;
      b+=max(a*.25-uBT,0.)*.2;}c+=b*uBloom;}
  c=mix(c,tone(c*.72),uTone);
  vec2 v=vP*vec2(.56,1.);c*=1.-uVig*smoothstep(.45,1.45,length(v));
  c=max(c,0.);c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
  float g=h21(gl_FragCoord.xy+uSeed*vec2(37.1,17.7))-.5;c+=g*uGrain;
  o=vec4(c,1.);}
`;
  const FULL_VS = `#version 300 es
precision highp float;uniform vec2 uRes;out vec2 vP;void main(){vec2 v=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*4.-1.;vP=v*vec2(uRes.x/uRes.y,1.);gl_Position=vec4(v,0.,1.);}
`;
  const TEXTQ_VS = `#version 300 es
precision highp float;uniform float uDepth;out vec2 vu;void main(){vec2 v=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;vu=v*.5+.5;gl_Position=vec4(v,uDepth*2.-1.,1.);}
`;
  const TEXTQ_FS = `#version 300 es
precision highp float;in vec2 vu;out vec4 o;uniform sampler2D uText;uniform vec3 uCol;
void main(){float m=texture(uText,vu).r;if(m<.02)discard;o=vec4(uCol,m);}
`;
  return { FULL_VS, WATER, IRON, SUN, HOLE, FLAT, PROTON_VS, PROTON_FS, TRACK_VS, TRACK_FS, SPARK_VS, SPARK_FS, POST, TEXTQ_VS, TEXTQ_FS };
})();
