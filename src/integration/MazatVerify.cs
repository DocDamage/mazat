using System;
using System.IO;
using System.Linq;
using UniGLTF;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using UnityEngine;

public static class MazatVerify
{
    [Serializable] class Kit { public Model[] models; }
    [Serializable] class Model { public string id, style; public string[] clips; public Lighting light; }
    [Serializable] class Lighting { public float azimuth, elevation, intensity; }

    // MToon10 uses its own LightMode, skipped by the standard URP forward pass.
    static void EnsureOutlinePass()
    {
        var pipeline = GraphicsSettings.currentRenderPipeline as UniversalRenderPipelineAsset;
        if (!pipeline) throw new Exception("Select an active Universal Render Pipeline asset in Graphics and Quality settings.");
        var settings = new SerializedObject(pipeline);
        var index = settings.FindProperty("m_DefaultRendererIndex").intValue;
        var data = settings.FindProperty("m_RendererDataList").GetArrayElementAtIndex(index).objectReferenceValue as UniversalRendererData;
        if (!data) throw new Exception("The default URP renderer must be a Universal Renderer.");
        var type = TypeCache.GetTypesDerivedFrom<ScriptableRendererFeature>()
            .FirstOrDefault(t => t.FullName == "VRM10.MToon10.MToonOutlineRenderFeature");
        if (type == null) throw new Exception("UniVRM MToon10 URP outline feature unavailable.");
        var existing = data.rendererFeatures.FirstOrDefault(item => item && item.GetType() == type);
        if (existing)
        {
            if (!existing.isActive) throw new Exception("MToon outlines are explicitly disabled on " + data.name);
            return;
        }
        var path = AssetDatabase.GetAssetPath(data);
        if (!path.StartsWith("Assets/") || !AssetDatabase.IsOpenForEdit(data))
            throw new Exception("Cannot add MToon outlines to " + path);
        var backup = Path.Combine(Environment.GetEnvironmentVariable("MAZAT_KIT"), Path.GetFileName(path) + ".bak");
        if (!File.Exists(backup)) File.Copy(path, backup);
        var feature = (ScriptableRendererFeature)ScriptableObject.CreateInstance(type);
        feature.name = "MToon outlines";
        AssetDatabase.AddObjectToAsset(feature, data);
        data.rendererFeatures.Add(feature);
        data.SetDirty();
        EditorUtility.SetDirty(data);
        AssetDatabase.SaveAssetIfDirty(data);
        Debug.Log("MAZAT enabled MToon outlines in " + path);
    }

    // Override materials on the scene instance only. Preserve the VRM prefab
    // and its original MToon bindings for reimport and world lighting.
    static void Retro(Model entry, GameObject actor)
    {
        var shader = AssetDatabase.LoadAssetAtPath<Shader>("Assets/Mazat/MazatPS2.shader");
        if (!shader || !shader.isSupported || ShaderUtil.ShaderHasError(shader))
            throw new Exception("Mazat PS2 shader unavailable");
        var light = entry.light;
        var sun = Quaternion.AngleAxis(light.azimuth - 31, Vector3.up) *
                  Quaternion.AngleAxis(41 - light.elevation, Vector3.right) *
                  new Vector3(-.72f, .91f, .68f).normalized;
        int index = 0;
        foreach (var mesh in actor.GetComponentsInChildren<SkinnedMeshRenderer>(true))
        {
            var mats = mesh.sharedMaterials;
            for (int i = 0; i < mats.Length; i++)
            {
                var source = mats[i];
                var name = source.name;
                var mat = new Material(shader);
                mat.SetTexture("_MainTex", source.GetTexture("_MainTex"));
                mat.SetColor("_Color", source.GetColor("_Color"));
                mat.SetFloat("_Cutoff", name.Contains("Arms") || name.Contains("Neck") ? .19f :
                    source.GetFloat("_AlphaMode") == 1 ? Mathf.Max(.37f, source.GetFloat("_Cutoff")) : .37f);
                var kind = new Vector4(.97f, 0, light.intensity / 100f, 0);
                if (name.Contains("Mazat") || name.Contains("Rose")) kind.y = 5;
                else if (name.Contains("Eye") || name.Contains("FaceBrow"))
                {
                    kind.x = .2f;
                    kind.y = name.Contains("EyeIris") ? 4 : 3;
                }
                else if (name.Contains("_SKIN")) { kind.x = .78f; kind.y = 1; }
                else if (name.Contains("_Hair")) { kind.x = .86f; kind.y = 2; }
                mat.SetVector("_Kind", kind);
                mat.SetVector("_Sun", sun);
                AssetDatabase.CreateAsset(mat, AssetDatabase.GenerateUniqueAssetPath(
                    $"Assets/Mazat/{entry.id}_PS2_{index++}.mat"));
                mats[i] = mat;
            }
            mesh.sharedMaterials = mats;
            PrefabUtility.RecordPrefabInstancePropertyModifications(mesh);
        }
    }

    static void Preview(Model entry, GameObject asset)
    {
        string path = "Assets/Mazat/" + entry.id + "_Mazat.unity";
        if (File.Exists(path)) return;
        var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene);
        var actor = (GameObject)PrefabUtility.InstantiatePrefab(asset, scene);
        if (entry.style == "PS2") Retro(entry, actor);
        float height = actor.GetComponentsInChildren<SkinnedMeshRenderer>(true).Max(m => m.bounds.max.y);
        var camera = new GameObject("Portrait").AddComponent<Camera>();
        camera.clearFlags = CameraClearFlags.SolidColor;
        camera.backgroundColor = new Color32(133, 148, 176, 255);
        camera.transform.position = new Vector3(0, height * .67f, height * 1.53f);
        camera.transform.rotation = Quaternion.Euler(0, 180, 0);
        camera.fieldOfView = 27;
        var key = new GameObject("Key").AddComponent<Light>();
        key.type = LightType.Directional;
        key.color = new Color32(255, 250, 244, 255);
        // Match the studio's 1.85 / pi key and 1.35 / pi diffuse fill.
        key.intensity = 1.85f / Mathf.PI * entry.light.intensity / 100f;
        key.transform.rotation = Quaternion.Euler(entry.light.elevation, 180 - entry.light.azimuth, 0);
        RenderSettings.ambientMode = AmbientMode.Flat;
        RenderSettings.ambientLight = new Color(.665f, .665f, .68f);
        camera.allowMSAA = true;
        // Disable the template's global filmic curve in this preview scene.
        var view = camera.GetUniversalAdditionalCameraData();
        view.renderPostProcessing = true;
        view.antialiasing = entry.style == "PS2" ? AntialiasingMode.None : AntialiasingMode.SubpixelMorphologicalAntiAliasing;
        view.antialiasingQuality = AntialiasingQuality.High;
        var neutral = new GameObject("Studio color").AddComponent<Volume>();
        neutral.priority = 100;
        neutral.isGlobal = true;
        var profile = ScriptableObject.CreateInstance<VolumeProfile>();
        AssetDatabase.CreateAsset(profile, AssetDatabase.GenerateUniqueAssetPath(Path.ChangeExtension(path, ".asset")));
        var tone = profile.Add<Tonemapping>();
        tone.mode.Override(TonemappingMode.None);
        AssetDatabase.AddObjectToAsset(tone, profile);
        EditorUtility.SetDirty(profile);
        AssetDatabase.SaveAssetIfDirty(profile);
        neutral.sharedProfile = profile;
        if (!EditorSceneManager.SaveScene(scene, path))
            throw new Exception("Could not save " + path);
    }

    // UniVRM leaves glTF clips out of VRM 1.0 imports. Save each one as an
    // .anim beside the model. Existing files are preserved.
    static int Clips(Model entry, GameObject asset, string path)
    {
        var names = entry.clips ?? new string[0];
        if (names.Length == 0) return 0;
        var folder = "Assets/Mazat/" + entry.id + "_Clips";
        if (!AssetDatabase.IsValidFolder(folder)) AssetDatabase.CreateFolder("Assets/Mazat", entry.id + "_Clips");
        using (var data = new UniGLTF.AutoGltfFileParser(Path.GetFullPath(path)).Parse())
            foreach (var source in data.GLTF.animations)
            {
                var file = $"{folder}/{source.name}.anim";
                if (File.Exists(file)) continue;
                var clip = new AnimationClip { name = source.name };
                foreach (var channel in source.channels)
                {
                    if (channel.target.path != "rotation") throw new Exception("Unsupported clip " + source.name);
                    var sampler = source.samplers[channel.sampler];
                    // VRM 1.0 import mirrors the X axis.
                    AnimationImporterUtil.SetAnimationCurve(clip,
                        AnimationImporterUtil.RelativePathFrom(data.GLTF.nodes, null, data.GLTF.nodes[channel.target.node]),
                        new[] { "localRotation.x", "localRotation.y", "localRotation.z", "localRotation.w" },
                        data.GetArrayFromAccessor<float>(sampler.input).ToArray(),
                        data.FlatternFloatArrayFromAccessor(sampler.output).ToArray(),
                        sampler.interpolation, typeof(Transform), (q, last) =>
                        {
                            var sign = q[0] * last[0] - q[1] * last[1] - q[2] * last[2] + q[3] * last[3] < 0 ? -1 : 1;
                            return new[] { sign * q[0], -sign * q[1], -sign * q[2], sign * q[3] };
                        });
                }
                clip.EnsureQuaternionContinuity();
                if (source.name.StartsWith("Weapon Grip ")) clip = Grip(clip, asset, folder);
                var settings = AnimationUtility.GetAnimationClipSettings(clip);
                settings.loopTime = true;
                AnimationUtility.SetAnimationClipSettings(clip, settings);
                AssetDatabase.CreateAsset(clip, file);
            }
        foreach (var name in names)
        {
            var clip = AssetDatabase.LoadAssetAtPath<AnimationClip>($"{folder}/{name}.anim");
            var keys = clip ? AnimationUtility.GetCurveBindings(clip) : new EditorCurveBinding[0];
            if (keys.Length == 0 || keys.Any(k => k.type == typeof(Transform) && !asset.transform.Find(k.path)))
                throw new Exception($"Clip {name} is missing or does not match the skeleton of {entry.id}");
        }
        return names.Length;
    }

    // A Humanoid Animator drives the fingers by muscle and ignores their bone
    // curves. Read the muscles from the gripping pose and key those.
    static AnimationClip Grip(AnimationClip bones, GameObject asset, string folder)
    {
        var side = bones.name.EndsWith("Right") ? "Right" : "Left";
        var clip = new AnimationClip { name = bones.name };
        var actor = UnityEngine.Object.Instantiate(asset);
        using (var handler = new HumanPoseHandler(actor.GetComponent<Animator>().avatar, actor.transform))
        {
            var pose = new HumanPose();
            // Sampling the clip would skip the fingers as well, so pose them by hand.
            foreach (var bone in AnimationUtility.GetCurveBindings(bones).GroupBy(k => k.path))
            {
                var turn = new Quaternion();
                foreach (var key in bone)
                    turn["xyzw".IndexOf(key.propertyName.Last())] = AnimationUtility.GetEditorCurve(bones, key).Evaluate(0);
                actor.transform.Find(bone.Key).localRotation = turn;
            }
            handler.GetHumanPose(ref pose);
            foreach (var finger in new[] { "Thumb", "Index", "Middle", "Ring", "Little" })
                foreach (var motion in new[] { "1 Stretched", "Spread", "2 Stretched", "3 Stretched" })
                {
                    var muscle = Array.IndexOf(HumanTrait.MuscleName, $"{side} {finger} {motion}");
                    clip.SetCurve("", typeof(Animator), $"{side}Hand.{finger}.{motion}",
                        AnimationCurve.Constant(0, bones.length, pose.muscles[muscle]));
                }
        }
        UnityEngine.Object.DestroyImmediate(actor);
        // Without a mask the clip would also reset the rest of the body.
        var mask = new AvatarMask();
        for (var part = AvatarMaskBodyPart.Root; part < AvatarMaskBodyPart.LastBodyPart; part++)
            mask.SetHumanoidBodyPartActive(part, part == (side == "Right" ? AvatarMaskBodyPart.RightFingers : AvatarMaskBodyPart.LeftFingers));
        AssetDatabase.CreateAsset(mask, AssetDatabase.GenerateUniqueAssetPath($"{folder}/{bones.name}.mask"));
        return clip;
    }

    public static void Run()
    {
        EnsureOutlinePass();
        var manifest = Path.Combine(Environment.GetEnvironmentVariable("MAZAT_KIT"), "manifest.json");
        foreach (var entry in JsonUtility.FromJson<Kit>(File.ReadAllText(manifest)).models)
        {
            string path = "Assets/Mazat/" + entry.id + ".vrm";
            // UniVRM caches the pipeline selected at first import.
            AssetDatabase.ImportAsset(path, ImportAssetOptions.ForceUpdate | ImportAssetOptions.ForceSynchronousImport);
            var asset = AssetDatabase.LoadAssetAtPath<GameObject>(path);
            if (!asset || !asset.TryGetComponent<Animator>(out var rig) || !rig.isHuman)
                throw new Exception("No humanoid rig on " + entry.id);
            var mats = asset.GetComponentsInChildren<SkinnedMeshRenderer>(true).SelectMany(m=>m.sharedMaterials).ToArray();
            var toon = mats.Count(m => m && m.shader && m.shader.isSupported &&
                m.shader.name == "VRM10/Universal Render Pipeline/MToon10" && !ShaderUtil.ShaderHasError(m.shader));
            if (toon == 0 || toon != mats.Count(m => m && m.shader && m.shader.name.Contains("MToon")))
                throw new Exception("Missing or incompatible URP MToon10 shader for " + entry.id);
            var clips = Clips(entry, asset, path);
            Preview(entry, asset);
            Debug.Log($"MAZAT OK {entry.id} Humanoid, MToon {toon}/{mats.Length}, clips {clips}");
        }
    }
}
