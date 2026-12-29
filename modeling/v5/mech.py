# where the machines sit (left side measured, right mirrored)
for s,x in((1,"l"),(-1,"r")):
    m=lambda v: mir(v,s); X=Vector((s,0,0)); kn,an,el,sh,hp,wr=[Vector((abs(head(b+"_l").x),head(b+"_l").y,head(b+"_l").z)) for b in("shin","foot","forearm","upper_arm","thigh","hand")]
    out=lambda y,z,x0=.34: hit(m((x0,y,z)),-X)[0]   # armour surface seen from the side
    back=lambda xx,z: hit(m((xx,.5,z)),(0,-1,0))[0]
    # rotary: hip, knee (both sides), ankle, elbow
    p=out(kn.y,kn.z); rotary("Knee_Motor_"+x,"shin_"+x,p-X*.004,X,.043,.020)
    p=out(an.y,an.z); rotary("Ankle_Motor_"+x,"foot_"+x,p-X*.003,X,.031,.015,24,8)
    p=out(hp.y,hp.z+.012,.30); rotary("Hip_Motor_"+x,"hips",p-X*.002,X,.050,.022,34,12)
    ex=Vector((.9451*s,0,.32677)); q=hit(m(el)+ex*.12,-ex)[0]; rotary("Elbow_Motor_"+x,"forearm_"+x,q-ex*.003,ex,.030,.014,24,8)
    # Pistons: both pins lie under the plates, so only the stretch across the joint shows. Most of them where the load is: hip, knee, ankle, waist.
    Y=Vector((0,1,0))
    for k,(x0,y0,x1,y1) in enumerate(((.099,.007,.101,.036),(.183,.007,.183,.036))): linear(f"Knee_Piston{k}_{x}","thigh_"+x,m((x0,y0,.690)),Y,"shin_"+x,m((x1,y1,.402)),Y,X,.0085,split=.20,rk=.74)
    for k,dx in enumerate((.0135,-.0135)): linear(f"Ankle_Piston{k}_{x}","shin_"+x,m((an.x+dx,.022,.215)),Y,"foot_"+x,m((an.x+dx,.060,.055)),Y,X,.0075,split=.46)
    linear("Hip_Piston_Rear_"+x,"hips",m((.106,.072,.945)),Y,"thigh_"+x,m((.110,.036,.715)),Y,X,.0145,split=.46)
    linear("Hip_Piston_Front_"+x,"hips",m((.118,-.098,1.040)),Y,"thigh_"+x,m((.122,-.119,.850)),Y,X,.0125,split=.36)
    for k,(y0,x0,y1,x1) in enumerate(((.022,.146,.018,.121),(-.040,.154,-.038,.142))): linear(f"Waist_Piston{k}_{x}","chest",m((x0,y0,1.232)),X,"hips",m((x1,y1,1.030)),X,Y,.0115,split=.45)
    d=(el-sh).normalized(); g=(wr-el).normalized(); b0=Vector((0,-1,0))
    for k,w in enumerate((.013,-.013)):
        f1=m(sh+d*.180)+ex*w; a=hit(f1+b0*.3,-b0)[0]; f2=m(el+g*.085)+ex*w; b=hit(f2+b0*.3,-b0)[0]; linear(f"Elbow_Piston{k}_{x}","upper_arm_"+x,a-b0*.034,a,"forearm_"+x,b-b0*.022,b,X,.0070,split=.34)
    # power: spine to hip, hip to knee, shoulder to elbow
    h0=out(hp.y,hp.z+.012,.30); c1=back(.075,1.10); cable("Cable_Hip_"+x,[c1+Vector((0,-.004,0)),c1+Vector((s*.030,.026,-.035)),h0+Vector((-s*.004,.085,.065)),h0+Vector((s*.006,.046,.012))],.0048,"spine","hips")
    k0=out(kn.y,kn.z); t1=out(hp.y+.03,.80,.30); cable("Cable_Knee_"+x,[h0+Vector((s*.008,.030,-.040)),t1+Vector((s*.010,.010,0)),out(kn.y+.018,.66,.30)+Vector((s*.009,.004,0)),k0+Vector((s*.010,.030,.030))],.0045,"thigh_"+x,"thigh_"+x)
    e0=hit(m(el)+ex*.12,-ex)[0]; s1=hit(m(sh+d*.10)+X*.2,-X)[0]; s2=hit(m(sh+d*.20)+X*.2,-X)[0]; cable("Cable_Elbow_"+x,[s1+Vector((s*.002,.02,0)),s2+Vector((s*.012,.022,.01)),e0+ex*.010+Vector((0,.022,.020))],.0040,"upper_arm_"+x,"forearm_"+x)
print("MECH",len(mc.objects))
