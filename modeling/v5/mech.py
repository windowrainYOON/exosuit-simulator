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
    # power cables: laid under the plates, seen only where they cross the waist, the back of the knee and the crook of the arm
    cable("Cable_Waist_"+x,[m((.140,-.008,1.250)),m((.149,-.009,1.185)),m((.150,-.009,1.120)),m((.146,-.010,1.060)),m((.136,-.010,1.010))],.0050,"chest","hips")
    cable("Cable_Knee_"+x,[m((.166,.004,.700)),m((.168,.026,.625)),m((.169,.036,.545)),m((.168,.037,.465)),m((.166,.030,.400))],.0045,"thigh_"+x,"shin_"+x)
    P=[]
    for q,deep in((sh+d*.180,.026),(el-d*.035,.003),(el+g*.030,.003),(el+g*.095,.024)): f3=m(q)+ex*.029; P.append(hit(f3+b0*.3,-b0)[0]-b0*deep)
    cable("Cable_Elbow_"+x,P,.0040,"upper_arm_"+x,"forearm_"+x)
print("MECH",len(mc.objects))
