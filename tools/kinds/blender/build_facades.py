"""Second-pass architecture studies. Use only the exported district gallery as input."""
from pathlib import Path
import math
import sys
import bpy
from mathutils import Vector
sys.path.insert(0, str(Path(__file__).resolve().parent))
from render_finish import render

PROFILES = {
    'house': ('6f8a75', 'f9efd6'), 'mansion': ('334b60', 'fff0ce'),
    'apartment': ('924c39', 'e3c6a0'), 'tower': ('285768', 'afdee0'),
    'castle': ('61464b', 'ccb69b'), 'shop': ('ae403d', 'ffedc2'),
    'mall': ('326661', 'ebbe66'), 'hospital': ('138385', 'f6fded'),
    'school': ('984c37', 'edbe6f'), 'factory': ('9a4730', '4d5d62'),
    'warehouse': ('415e75', 'e8ac40'), 'hotel': ('643046', 'efbf63'),
    'temple': ('9d382c', 'dfaa4c'), 'outpost': ('5e6343', 'be9358'),
    'bunker': ('4d594f', 'bfa046'), 'station': ('1f514e', 'f5d492'),
    'village_hall': ('633b2e', 'f3dbae')
}
def shade(code):
    found = bpy.data.materials.get('Finish_' + code)
    if found:
        return found
    mat = bpy.data.materials.new('Finish_' + code)
    mat.diffuse_color = tuple((v / 255)**2.2 for v in bytes.fromhex(code)) + (1,)
    mat.roughness = .79
    return mat

def build(parent, kind, last, n):
    base = parent.matrix_world.translation
    # All instances come from district-gallery.mjs. World +Z in MAZAT is -Y here.
    ox, oy, oz = base
    side = -1 if oy > 0 and 'lot' in parent.name else 1
    w, d = parent.dimensions.x, parent.dimensions.y
    cap = .3 + 2.8*n
    accent, cream = PROFILES[kind]
    edge, warm = '303b43', 'ffc574'
    def point(x, v, z):
        return Vector((ox + x*side, oy - (d*.5 + v)*side, z))
    def part(obj, role, colour, owner):
        obj.name = kind + '_' + role
        obj['mazat_owner'] = owner.name
        obj['role'] = 'facade-study'
        obj.data.materials.append(shade(colour))
        obj.parent = owner
        obj.matrix_parent_inverse = owner.matrix_world.inverted()
        return obj
    def box(role,x,y,z,a,b,c,col,owner=parent,tilt=0):
        bpy.ops.mesh.primitive_cube_add(size=1, location=point(x,y,z))
        obj = bpy.context.object
        obj.scale = (a,b,c)
        obj.rotation_euler.y = tilt*side
        return part(obj,role,col,owner)
    def tube(role,x,y,z,r,h,col,owner=parent,top=None,turn=False):
        bpy.ops.mesh.primitive_cone_add(vertices=16,radius1=r,radius2=r if top is None else top,
            depth=h,location=point(x,y,z),rotation=(math.pi/2 if turn else 0,0,0))
        return part(bpy.context.object,role,col,owner)
    def clock(x,y,z,r):
        tube('clock_rim',x,y,z,r,.16,edge,last,turn=True)
        tube('enamel',x,y+.10,z,.85*r,.06,'fff1ca',last,turn=True)
        for i in range(12):
            a=i*math.pi/6
            box('hour',x+.67*r*math.sin(a),y+.14,z+.67*r*math.cos(a),.035,.025,.1*r,edge,last,a)
        for a,k in [(-1.05,.38),(.32,.57)]:
            box('hand',x+.5*k*r*math.sin(a),y+.16,z+.5*k*r*math.cos(a),.04,.025,k*r,edge,last,a)
    def lamp(x):
        box('sconce',x,.15,2.08,.15,.26,.34,edge)
        box('opal',x,.25,2.08,.17,.18,.24,warm)
    for s in [-1,1]:
        lamp(s*w*.31)
        box('corner',s*(w/2-.14),.07,cap/2,.27,.17,cap,accent)
    if last.name.endswith('_ridge'):
        bottom = cap-.16
        lift = last.matrix_world.translation.z - bottom
        if lift <= .1:
            raise ValueError('Unexpected ridge height for '+kind)
        for s in [-1,1]:
            bpy.ops.mesh.primitive_cube_add(size=2, location=point(s*(w*.5-.045),-d*.5,bottom))
            closure = bpy.context.object
            for v in closure.data.vertices:
                x,y,z = v.co
                v.co = (x*.065, y*(.018 if z>0 else d*.5), lift if z>0 else 0)
            closure.data.update()
            part(closure,'gable_end',cream,last)
            box('tie',s*w*.5,-d*.5,bottom+.07,.21,d,.15,accent,last)
            box('king_post',s*w*.5,-d*.5,bottom+lift*.47,.20,.13,lift*.94,accent,last)
    if kind in ['shop','mall','hotel','station','hospital','warehouse','factory']:
        span=w*(.8 if kind not in ['shop','hotel'] else .72)
        count=15 if kind=='shop' else 1
        for i in range(count):
            x=span*((i+.5)/count-.5)
            col=cream if i%2 else accent
            box('awning',x,.70,2.89,span/count,1.49,.13,col)
            box('valance',x,1.38,2.74,span/count,.15,.25,col)
        box('welt',0,1.39,2.59,span,.17,.045,cream)
        for s in [-1,1]:
            x=s*(span/2-.15)
            box('awning_post',x,1.20,1.34,.145,.145,2.68,accent)
            box('foot',x,1.20,.27,.28,.32,.54,edge)
            if kind=='shop':
                box('display_case',s*w*.307,.21,1.4,1.55,.42,1.27,accent)
                box('display_back',s*w*.307,.44,1.4,1.41,.04,1.12,'324651')
                for j in [-1,0,1]:
                    box('shelf',s*w*.307,.56,1.26+j*.34,1.37,.29,.045,cream)
                    for k in range(4):
                        tube('ceramics',s*w*.307+(k-1.5)*.29,.55,1.40+j*.34,.105,.22,[warm,accent,cream,'559588'][k],top=.065)
        if kind=='hotel':
            for i in range(19):
                tube('marquee',span*((i+.5)/19-.5),1.48,2.74,.049,.05,warm,turn=True)
            for s in [-1,1]:
                box('vertical_light',s*w*.425,.20,cap/2,.14,.14,cap,cream)
        if kind=='mall':
            for i in range(6):
                x=w*(i/6-.42)
                box('banner',x,.28,4.38,.94,.14,2.19,accent if i%2 else cream)
                box('banner_medallion',x,.39,4.7,.49,.08,.49,cream if i%2 else accent,parent,.7854)
        if kind=='hospital':
            box('medical_sign',0,.22,cap+.52,1.62,.29,1.60,accent,last)
            for a,c in [(.39,1.17),(1.17,.39)]:
                box('aid',0,.40,cap+.52,a,.09,c,cream,last)
        if kind=='station':
            clock(0,.43,cap+.24,.82)
            for i in range(7):
                box('cantilever',(i-3)*span/6,.74,3.04,.095,1.55,.2,cream)
        if kind=='factory':
            for i in range(2):
                x=w*(.24+.14*i)
                tube('kiln_stack',x,-d*.68,cap+2.1,.63,5.7,accent,last,.44)
                for z in [4.23,4.73]:
                    tube('stack_band',x,-d*.68,cap+z,.48,.23,cream,last)
        if kind=='warehouse':
            for s in [-1,1]:
                for i in range(9):
                    box('loading_shutter',s*w*.28,.14,.51+i*.228,w*.25,.18,.208,accent)
                for k in [-1,1]:
                    tube('dock_guard',s*w*.28+k*w*.116,.65,.42,.089,.84,cream)
    if kind in ['castle','outpost','bunker']:
        for s in [-1,1]:
            x=s*(w/2-.6)
            if kind=='castle':
                h=cap+1.65
                tube('round_tower',x,-.1,h/2,1.13,h,cream)
                tube('battlement',x,-.1,h,1.31,.45,accent)
                for j in range(10):
                    a=j*math.pi/5
                    box('merlon',x+1.05*math.sin(a),-.1+1.05*math.cos(a),h+.48,.44,.44,.62,cream)
                tube('spire',x,-.1,h+1.75,1.11,3.15,accent,parent,.03)
            elif kind=='outpost':
                for k in [-1,1]:
                    box('watch_leg',x+.4*k,-.52,cap+1,.14,.15,2.1,accent,last)
                box('watch_box',x,-.52,cap+1.62,1.51,1.6,.81,cream,last)
                box('watch_roof',x,-.52,cap+2.57,1.9,1.92,.18,accent,last)
            else:
                for i in range(4):
                    box('armour',s*(1.45+i*.68),.52,1.28,.62,1,2.56,accent)
                box('embrasure',s*w*.28,1.047,1.63,2.36,.08,.18,edge)
        if kind=='castle':
            for i in range(9):
                box('merlon',(i-4)*1.02,.04,cap+.95,.59,.53,.47,cream,last)
    if kind in ['house','mansion','temple','school','village_hall']:
        span=w*(.76 if kind in ['mansion','temple'] else .49)
        for s in [-1,1]:
            for row in range(2 if kind in ['temple','mansion'] else 1):
                x=s*(span/2-.19-row*.69)
                tube('pillar',x,1.08,1.51,.156,2.84,accent,parent,.123)
                for z in [.2,2.78]:
                    box('capital',x,1.08,z,.45,.42,.31,cream)
        box('porch',0,.67,2.91,span+.5,1.62,.2,accent)
        for s in [-1,1]:
            box('porch_gable',s*span*.25,.67,3.41,.55*span,1.62,.18,cream,parent,s*math.atan(1.94/span))
        if kind=='temple':
            for i in range(2):
                tube('tier',0,-d/2,cap+2.04+i*.87,3.11-i*.84,.97,accent,last,.63)
            tube('finial',0,-d/2,cap+3.74,.23,1.4,cream,last,.035)
        if kind=='school':
            box('clock_wall',0,.12,cap+.4,2.54,.47,2.28,accent,last)
            clock(0,.52,cap+.58,.88)
        if kind=='village_hall':
            box('belfry',0,-d/2,cap+2.4,1.74,1.74,2.15,cream,last)
            tube('bell_roof',0,-d/2,cap+4.03,1.55,1.77,accent,last,.05)
            clock(0,-d/2+1,cap+2.7,.55)
        if kind=='mansion':
            for side_x in [-1,1]:
                tube('estate_bay',side_x*w*.37,0,cap/2,1.19,cap,cream)
                tube('bay_cap',side_x*w*.37,0,cap+.62,1.43,1.48,accent,parent,.06)
    if kind in ['apartment','tower']:
        for level in range(1,n):
            z=.3+2.8*level
            if kind=='apartment':
                x=(-1 if level%2 else 1)*w*.16
                box('balcony',x,.71,z,w*.55,1.44,.17,cream)
                box('rail',x,1.36,z+1,w*.55,.09,.09,accent)
                for i in range(11):
                    box('baluster',x+w*.053*(i-5),1.36,z+.51,.055,.055,.99,accent)
            else:
                box('spandrel',0,.13,z,w,.32,.23,accent)
        if kind=='tower':
            for i in [-3,-2,2,3]:
                box('mullion',i*w*.14,.21,cap*.5,.245,.54,cap+.8,cream)
            for i in range(3):
                box('setback',0,-d/2,cap+.51+i*.83,w*(.72-.19*i),d*(.72-.19*i),1.02,accent,last)

def fit(name, meshes):
    objects = {o.name:o for o in meshes}
    kind = name.split('-')[0]
    floors = int(name.split('-')[1]) if '-' in name else 1 + sum(
        'finish_main_f'+str(i)+'_frontlintel' in objects for i in (1,2,3))
    for i in range(4 if kind=='city_block' else 1):
        prefix = 'finish_main_' + ('lot'+str(i)+'_' if kind=='city_block' else '')
        k = ['house','shop','village_hall','outpost'][i] if kind=='city_block' else kind
        parent = objects[prefix+'foundation']
        top = next((objects[key] for key in [prefix+'roof',prefix+'ridge','finish_level_'+str(floors-1)+'_roof'] if key in objects),parent)
        build(parent,k,top,floors)
    bpy.context.view_layer.update()

if __name__=='__main__':
    if not bpy.app.background:
        raise RuntimeError('Use a clean background process')
    source, out = [Path(s).resolve() for s in sys.argv[sys.argv.index('--')+1:]]
    out.mkdir(parents=True,exist_ok=False)
    names = [*PROFILES,'city_block','apartment-10','hotel-12','hospital-15','tower-20']
    for name in names:
        render(source,out,name,[name+'.glb'],prepare=fit)
