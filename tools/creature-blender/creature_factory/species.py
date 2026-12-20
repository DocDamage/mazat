"""Production-oriented stylized archetype proportions and capability configuration."""
from dataclasses import dataclass

@dataclass(frozen=True)
class Species:
    id:str; name:str; length:float; height:float; width:float
    muzzle:float; neck:float; tail:float; wings:bool; mount:bool; swim:bool
    kind:str; coat:tuple; accent:tuple; walk:float; run:float; flight:float; swim_speed:float

SPECIES={
 "horse":Species("horse","Embercrest Horse",2.55,1.62,.76,.58,1.04,1.19,False,True,True,"equine",(.36,.125,.047),(.055,.034,.025),1.8,9,24,2.8),
 "dragon":Species("dragon","Aetherwing Dragon",4.1,2.05,1.25,.93,1.32,3.0,True,True,True,"dragon",(.095,.26,.22),(.65,.30,.11),2.5,9,32,5),
 "wolf":Species("wolf","Ashfang Wolf",1.44,.82,.44,.45,.37,.75,False,False,True,"canine",(.27,.29,.33),(.10,.12,.16),1.4,7,18,2.2),
 "griffin":Species("griffin","Stormplume Griffin",2.7,1.65,.87,.56,.81,1.25,True,True,False,"griffin",(.53,.31,.13),(.84,.73,.44),2.0,8,28,3),
 "riverdrake":Species("riverdrake","Tidecoil River Drake",3.25,1.15,.88,.58,.65,2.35,False,True,True,"river",(.045,.28,.39),(.20,.66,.66),1.7,5.5,20,7.5)
}

def dimensions(s):
    return dict(rump=-s.length*.30, shoulder=s.length*.29, hip=s.height*.82,
                chest=s.height*.90, belly=s.height*.59, withers=s.height,
                neck_base=s.length*.34, head_f=s.length*.47+s.neck*.36,
                head_h=s.height+s.neck*.62, head_r=s.width*.42)
