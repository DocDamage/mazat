"""Create editable Actions with baked quaternion curves, timing and markers."""
import bpy, math
from .motion import Motion,catalog
from .poses import pose

def bake_actions(rig,fps=30,sample_step=2):
    m=Motion(rig);obj=rig.obj;obj.animation_data_create();clips={}
    for name,(seconds,loop) in catalog(rig.s).items():
        # Actions have unique exact names within one-asset blend.
        if bpy.data.actions.get(name):raise ValueError("Action name already exists: "+name)
        action=bpy.data.actions.new(name);action.use_fake_user=True;obj.animation_data.action=action
        frame_count=max(2,round(seconds*fps));frames=sorted(set(range(0,frame_count+1,sample_step))|{frame_count})
        previous={}
        for f in frames:
            t=f/frame_count
            pose(m,name,0 if loop and f==frame_count else t)
            for p in obj.pose.bones:
                q=p.rotation_quaternion.copy()
                if p.name in previous and previous[p.name].dot(q)<0:q.negate()
                p.rotation_quaternion=q;previous[p.name]=q
                p.keyframe_insert("rotation_quaternion",frame=f+1,group=p.name)
                # Translations baked on body, and on IK chains (matrix solve may yield tiny residuals).
                p.keyframe_insert("location",frame=f+1,group=p.name)
        for fc in action.fcurves:
            for k in fc.keyframe_points:k.interpolation="LINEAR"
        if name in ("walk","trot","canter","gallop","sprint"):
            for label,frac in [("Stance",0),("Swing",.65)]:action.pose_markers.new(label).frame=1+round(frac*frame_count)
        if name in ("mountAccept","dismountAccept","airCatch","airRelease"):
            for label,frac in [("Approach",0),("Contact",.35),("Transfer",.70),("End",1)]:action.pose_markers.new(label).frame=1+round(frac*frame_count)
        clips[name]={"name":name,"loop":loop}
        obj.animation_data.action=None
    m.reset()
    obj.animation_data.action=bpy.data.actions["idle"]
    bpy.context.scene.frame_set(1)
    return clips
