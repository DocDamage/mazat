export const solRecipe = {
  inputVrm: "Samples/Sol.vrm",
  name: "Lagoon",
  shading: { preset: "Anime" },
  tints: { 0: "#159591" },
};
const code = (text) => "<pre><code>" + text + "</code></pre>";
const integrate =
  '<p>Start by <a href="#docs/engines">creating an integration kit</a> for this engine. Keep the original kit for verification.</p>';
export const guides = {
  intro: [
    "Introduction",
    `<p>Mazat is a free editor for rigged, anime style 3D characters. It’s built for quick prototypes in game and media productions. Pick a template or start from scratch. Change the look, then try the exported VRM model in a 3D scene.</p>
 <h3>What Mazat is best for</h3>
 <p>This tool enables creators to get to higher fidelity levels in their prototypes quicker. Mazat provides a character builder for popular game visual styles. Mazat users can also <a href="https://github.com/maravillalabs/mazat">fork the project</a> and use it as a harness for making their own style of characters and their own custom assets. This allows creators to save time and tokens in their creative projects. The tool is also built with <a href="#docs/agents">agents</a> in mind, so if one needs characters made on the fly, agents can do it well.</p>
 <h3>When to use another tool</h3>
 <p>For photorealistic humans, we recommend <a href="https://www.metahuman.com/">Epic’s MetaHuman</a>. For sculpting, rigging or building a new accessory from scratch, use a modeling tool such as <a href="#docs/blender">Blender</a>. Bring the finished character back into Mazat as a VRM. You can also use more popular 3D creation tools such as <a href="https://www.tripo3d.ai/">Tripo</a> for accessories.</p>`,
  ],
  start: [
    "Getting started",
    `<p><a href="./studio/">Launch the editor in your browser</a> with WebGL 2. Choose a template or select <b>New character</b> to choose a style and body. You can also import a self-contained VRM 1.0. Your edits stay on this device. Save a project file to move between browsers.</p><p>Generate an integration kit directly in the browser. For offline use and local agent tools, download Mazat for Windows or macOS. The desktop launcher requires Python 3.10 or newer. Our recommendation is to try the app in browser first to see if you like it, and then download locally if you like it. It will run faster locally.</p>
 <button class="btn gold" data-get>Download Mazat</button>
 <h3>1. Start the desktop editor</h3><p>Extract the ZIP into a writable folder. On Windows, double-click <b>Start Studio.cmd</b>. On macOS, open Terminal in the extracted folder and run</p>${code("python3 launch.py")}
 <p>Keep the terminal open while you work. If a browser tab doesn’t open, visit <a href="http://127.0.0.1:46127/" target="_blank" rel="noopener">127.0.0.1:46127</a>. Press Ctrl+C in the terminal to stop the local server.</p>
 <h3>2. Open a character</h3><p>Select Mika under <b>Templates</b>. Try a new cut in <b>Hair</b> or switch tops in <b>Clothes</b>. To use a saved project or a VRM, choose <b>Open character</b>.</p>
 <h3>3. Save your first change</h3><p>Choose <b>Shading → Anime</b> and adjust the outline. Save an editable project, then select <b>Export VRM</b>. You can try the exported model in Canopy Walk using the file button.</p><button data-play class="btn">Play demo</button>`,
  ],
edit: [
    "Editing a model",
    `<p>Try the highlighted controls below to see each change. In Mazat, drag the preview to orbit and choose <b>Face</b>, <b>Torso</b> or <b>Full body</b> to frame the area you’re editing.</p>
    <p class="guide-note">Start from a template or new character to use the complete wardrobe, hairstyles and body controls. With an imported VRM, start with <b>Shading</b> and <b>Clothes → Material</b>. Available edits depend on the model.</p>

    <h3>Change the hair</h3>
    <p>Open <b>Hair → Styles</b> and pick a cut. Choose a <b>Hair color</b> tile separately. Try the same color on two cuts, then turn the head to check the fringe and ears.</p>
    <figure data-example="hair"></figure>
    <p>For a custom cut, combine <b>Front</b> and <b>Back</b> pieces. Use <b>Length</b> and <b>Volume</b> to adjust the fit.</p>

    <h3>Choose a body type</h3>
    <p>In <b>Body → Style</b>, pick <b>Anime</b> for full-size proportions, <b>Chibi</b> for a compact silhouette or <b>PS2</b> for a retro look. For Anime and PS2, choose a <b>Physique</b> before adjusting the sliders. Changing the preset resets those adjustments.</p>
    <figure data-example="body"></figure>
    <p>Use <b>Shoulders &amp; arms</b>, <b>Torso</b> and <b>Lower body</b> to refine the shape. Check sleeves and waistbands from the side.</p>

    <h3>Compare shader styles</h3>
    <p>Open <b>Shading</b> and switch presets under the same light. Watch the shadow under the bangs, the highlights on the hair and the line around the jaw.</p>
    <figure data-example="shade"></figure>
    <p><b>Flat</b> softens shadows. <b>Anime</b> gives a crisp cel shade. <b>Hoyo</b> adds a third tone and rim light. <b>Manga</b> uses black and white with heavier outlines. The PS2 style has its own shading controls.</p>
    <p>Adjust <b>Cel threshold</b> to move the shadow boundary. Double-click a slider to reset it. On an imported character, choose <b>Restore imported materials</b> to return to the original look.</p>

    <h3>Dress and recolor</h3>
    <p>Under <b>Clothes</b>, choose <b>Tops</b> and <b>Bottoms</b> separately, or use <b>Outfits</b> for a one-piece look. The first tile, <b>None</b>, clears that slot.</p>
    <figure data-example="cloth"></figure>
    <p>Pick a material or dye area, then choose a <b>Fabric color</b>. Choose <b>All</b> when available to recolor the whole garment. For an imported VRM, select a material by name and check which part changes.</p>

    <h3>Make a new accessory</h3>
    <p>Open a copy of your VRM in Blender with the <a href="https://vrm-addon-for-blender.info/en-us/">VRM Add-on</a>. To add glasses, fit the frames to the face, parent them to the head bone and check the fit as the head turns. Export a self-contained VRM 1.0 with the frames included, then reopen it in Mazat.</p>`,
  ],
  export: [
    "Exporting a model",
    `<p>Choose <b>Save</b> to keep an editable <code>.avatar.json</code> project. Select <b>Export VRM</b> to download a rigged <code>.vrm</code> character with its textures, materials and supported facial expressions.</p>
    <p>The motion library, automatic blinks and expression timing are editor previews. Create that timing in your game or animation timeline.</p>

    <h3>Animate the face</h3>
    <p>In <b>Motion → Expression</b>, try a blink, a smile and a speech sound. Choose <b>Face</b> for a close-up. The list comes from the loaded character. The sample robots have no face expressions.</p>
    <figure data-example="face"></figure>
    <p>After import, use your VRM loader’s expression controls. Keyframe the weight of <code>blink</code> from 0 to 1 and back to 0 over about 0.2 seconds. Fade in <code>happy</code> for a smile. For dialogue, match the available <code>aa</code>, <code>ih</code>, <code>ou</code>, <code>ee</code> and <code>oh</code> mouth shapes to the audio. Return each weight to 0 as the sound ends.</p>
    <p>With the <a href="#docs/web">Three.js kit</a>, use the <code>vrm</code> returned by <code>loadMazat</code>. Call this once per frame with elapsed time and frame delta in seconds. It plays a single blink at the start of the shot.</p>
    ${code(`function updateFace(vrm, elapsed, delta) {
  const face = vrm.expressionManager
  if (face?.getExpression("blink")) {
    const t = Math.min(1, Math.max(0, elapsed / 0.2))
    face.setValue("blink", 1 - Math.abs(2 * t - 1))
  }
  vrm.update(delta)
}`)}
    <p>If the importer exposes only blend shapes, inspect their names and animate the matching shapes directly. Test the face while the body moves. <a href="https://vrm.dev/en/vrm/vrm_features/">VRM expression guide</a></p>

    <h3>Add a walk from Mixamo</h3>
    <ol>
      <li>Import the character with the <a href="#docs/engines">integration kit</a>. Keep its VRM rig and materials.</li>
      <li>Pick a humanoid and a walk on <a href="https://www.mixamo.com/">Mixamo</a>. Choose <b>In Place</b> if your controller moves the character. Download the animation as <b>FBX</b> with <b>Without Skin</b> when available.</li>
      <li>Import the FBX separately. Retarget the clip by matching the source skeleton’s hips, spine, arms and legs to the corresponding bones on your character. Align their rest poses first.</li>
      <li>Loop the walk and watch the feet and hands. If the character moves twice as far as expected, check whether both the clip and controller move the root. Adjust foot contacts for shorter Chibi legs.</li>
    </ol>
    <p>In Unity, configure both rigs as Humanoid and play the clip through an Animator. In Unreal, use an <a href="https://dev.epicgames.com/documentation/en-us/unreal-engine/ik-rig-animation-retargeting-in-unreal-engine">IK Retargeter</a>. In Godot, map both skeletons to a <a href="https://docs.godotengine.org/en/stable/tutorials/assets_pipeline/retargeting_3d_skeletons.html">humanoid bone profile</a>. For Three.js, you can retarget in Blender and bake the motion onto a matching rig before loading the clip.</p>

    <h3>Find or create animations</h3>
    <p>Buy a pack that fits your character, use free clips licensed for your project, or create original movement with an AI agent and animation tools.</p>
    <ul>
      <li><a href="https://www.mixamo.com/">Adobe Mixamo</a> offers ready-made humanoid actions. Try an idle, a walk and a run to test your rig.</li>
      <li><a href="https://research.nvidia.com/labs/sil/projects/kimodo/">NVIDIA Kimodo</a> generates motion from text and constraints such as target poses.</li>
      <li><a href="https://github.com/NVlabs/motionbricks">NVIDIA MotionBricks</a> generates movement between poses. An agent can help you set up the tools and adapt the results to your skeleton.</li>
    </ul>
    <p>Browse animation packs on the <a href="https://assetstore.unity.com/3d/animations">Unity Asset Store</a>, <a href="https://booth.pm/en/browse/3D%20Motion%20%26%20Animation">BOOTH</a> and <a href="https://www.fab.com/category/animation">Fab</a>. Check the file format, target skeleton and engine requirements before buying.</p>

    <h3>Sharing animation files</h3>
    <p>A license can allow a clip in a finished game or film while restricting distribution of the original file. Before sharing an editable project or publishing a repository, check the terms for each clip, including free downloads. For generated motion, check the model and input licenses too.</p>
    <p>When redistribution is restricted, link to the source so each creator can obtain their own license. Keep the license and any required credits with your production records. See <a href="https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html">Adobe’s Mixamo FAQ</a>, <a href="https://support.unity.com/hc/en-us/articles/205623589-Can-I-use-assets-from-the-Asset-Store-in-my-commercial-game">Unity’s licensing guide</a> and the <a href="https://www.fab.com/eula">Fab Standard License</a>.</p>`,
  ],
  optimize: [
    "Model optimization",
    `<p>Start with the exported VRM in a typical scene. Measure frame time on your target device with the expected number of characters. A crowd seen from above can use simpler meshes than a lead character in a close-up.</p>
    <h3>Choose what to reduce</h3>
    <p>For a high triangle count, inspect dense hair, accessories and clothing first. If texture memory is the issue, check oversized maps. If draw calls are high, inspect material slots. Compare the result at the camera distance players will use.</p>
    <h3>Give an agent access to Blender</h3>
    <p>Give your agent a copy of the <code>.vrm</code> file and access to Blender with the <a href="https://vrm-addon-for-blender.info/en-us/">VRM Add-on</a>. Replace the bracketed details in this prompt. If you have no triangle budget yet, enter “suggest one after inspection.”</p>
    <pre class="agent-prompt"><code>Optimize [character.vrm] in Blender for [engine and device]. The camera shows [distance or shot type], with [number] characters on screen. Target [triangle budget] per character.

Work locally on a duplicate. Keep the source intact. Import with the VRM Add-on and record the triangle count by mesh, material slots, texture sizes and file size. Save front and side reference renders.

Reduce dense geometry in hair, clothing and accessories first. Protect the silhouette, joints, fingers, UV seams, custom normals and skin weights. Avoid changing topology on meshes with expression shape keys. Preserve the humanoid bone hierarchy, facial expressions, spring bones, colliders, MToon materials, outlines and usage metadata. If the target would break these, keep the best safe result and explain the tradeoff.

Export a separate optimized VRM 1.0 and save the working .blend file. Reimport the VRM in a clean scene. Compare the same views and test a blink, smile, mouth shape, bent elbows and knees, and a walk if available. Check for clipping, sliding, missing textures and broken outlines.

Report before and after counts, file sizes, output paths, comparison renders and any checks you could not run.</code></pre>
    <h3>Check the result in your engine</h3>
    <p>Load the optimized VRM beside the original under the same light. Compare the face in close-up, the outline at gameplay distance and frame time on the target device. Keep the higher-detail version for close shots if needed.</p>
    <p><a href="#docs/engines">Create an integration kit</a> for the optimized file when you’re ready to test it.</p>`,
  ],
  agents: [
    "Working with agents",
    `<p>Install Node.js 22.12+ and run the following in your extracted Mazat folder. The visual editor itself does not need Node.</p>${code("npm ci --omit=dev\nnode tools/create.mjs --list")}
 <h3>Give your agent a task</h3><p>Choose <b>Build with an agent</b> on the editor home screen and copy the local instructions. Paste them into your coding agent and describe the change.</p>
 ${code("Start from Mika. Use the clothing catalog to choose a teal jacket and the hair catalog to find a short bob. Keep Anime shading. Save a project and export a VRM.")}
 <h3>Use the command line</h3><p>The ZIP includes <code>examples/sol.json</code>. Run it from the extracted folder to try this edit.</p>${code(JSON.stringify(solRecipe, null, 2))}
 ${code("node tools/create.mjs examples/sol.json lagoon")}<p>Find both outputs in the new folder under <code>exports/</code>. Index 0 refers to Sol’s jacket. Inspect other models before picking an index.</p>
 <h3>Connect over MCP</h3><p>In a trusted MCP client, configure a local stdio server with command <code>node</code> and the absolute path to <code>tools/mcp.js</code> as its argument. Use <code>inspect_avatar</code> before <code>create_avatar</code>. Review your client’s file access and data sharing settings before using private models.</p>`,
  ],
  engines: [
    "Engine integrations",
    `<p>On the home screen choose <b>Integrate with agent</b>. Select your engine, add VRMs or recent characters, then choose <b>Get integration kit</b>.</p>
 <h3>Install in a test project</h3><p>Back up the project and close the engine editor. Extract the ZIP outside the project. Paste the copied instructions into a coding agent with project access, or run the installer from the extracted kit with Python 3.10+.</p>
 ${code('python integrate.py "/absolute/path/to/project"')}<p>Use <code>python3</code> on macOS. Installation can download dependencies and change project settings. Keep the kit and check the log for changes if installation stops.</p>
 <h3>Check the preview</h3><p>Select your target for scene paths and shader setup. These are <b>integration kits</b>. The tested configurations cover Windows editor or browser previews. Test builds, physics, animation retargeting and target hardware separately.</p>
 <p><a href="#docs/unity">Unity</a> · <a href="#docs/unreal">Unreal Engine</a> · <a href="#docs/godot">Godot</a> · <a href="#docs/web">Three.js</a> · <a href="#docs/blender">Blender</a></p>`,
  ],
  unity: [
    "Unity",
    integrate +
      `<h3>Unity 6 · URP</h3><p>Use a project with an active Universal Render Pipeline asset and Universal Renderer. The kit uses UniVRM’s MToon10. Open the generated scene ending in <code>_Mazat.unity</code> in <code>Assets/Mazat/</code>.</p>
 <h3>Missing outlines</h3><p>Verify that the active renderer includes UniVRM’s outline feature. The installer backs up the default renderer before adding the feature. It affects MToon objects across all scenes using that renderer. An explicitly disabled feature stays disabled.</p>`,
  ],
  unreal: [
    "Unreal Engine",
    integrate +
      `<h3>Unreal 5.9 · Windows D3D12</h3><p>Open the generated <code>MazatPreview</code> map in the model folder under <code>/Game/Mazat/</code>. Pilot the preview camera for the studio view.</p>
 <h3>Choose the lighting</h3><p>Use the VRM4U mesh with MToon Lit for moving world lights. The separate <code>Studio/SK_Studio</code> variant uses a fixed key and fill, with a view-dependent contour. World shadows and special VRM effects can differ from the editor.</p>`,
  ],
  godot: [
    "Godot",
    integrate +
      `<h3>Godot 4.6 · Forward+</h3><p>Allow the Godot VRM importer to finish. Find the model in <code>res://Mazat/</code>, open the scene whose name ends in <code>_Preview.tscn</code>, and press F6.</p><p>Keep the preview as a reference for lighting and test your own character controller in a separate scene.</p>`,
  ],
  web: [
    "Three.js",
    integrate +
      `<h3>Three.js r180 · npm</h3><p>Serve your project’s <code>public/</code> from the site root. The kit installs models in <code>public/mazat/</code> and the helper in <code>src/mazat/loader.mjs</code>.</p>
 ${code('import { previewMazat } from "./mazat/loader.mjs"\nawait previewMazat(id, canvas)')}<p>Supply the model ID from the kit manifest and a canvas element. For gameplay use <code>loadMazat</code> and update the VRM with elapsed seconds each frame. The playable example uses its own controller and animation.</p><button class="btn" data-play>Play Canopy Walk</button>`,
  ],
  blender: [
    "Blender",
    `<p>Choose <b>Export VRM</b> in Mazat. Install the <a href="https://vrm-addon-for-blender.info/en/">VRM Add-on for Blender</a>, then choose <b>File → Import → VRM</b> and select the exported file.</p>
    <h3>Check the character</h3>
    <p>In Material Preview, check the face, sleeves and outlines. Select the armature and switch to Pose Mode to test the joints. Save a separate <code>.blend</code> file so you keep the original VRM.</p>
    <h3>Match the editor preview</h3>
    <p>For a prepared scene, generate a <a href="#docs/engines">Three.js integration kit</a> and extract it. Follow the Blender instructions in the kit README to run <code>blender_preview.py</code> with your model ID. This sets up the camera, lighting and materials, including the faceted PS2 look.</p>
    <p>Check <a href="https://github.com/maravillalabs/mazat/blob/main/docs/compatibility.md">tested versions and rendering differences</a> before production.</p>`,
  ],
  inspiration: [
    "Inspiration",
    `<p>Pablo Stanley, KenneyNL, and the Civitai and ComfyUI communities inspired me to build Mazat. I’ve always admired how generously they share tools that help other people create.</p>
    <p>I’ve worked in game development for a number of years. It has been frustrating how much time in development was lost on time-consuming tedious tasks, repetitive tasks and more. The game space prides itself on game jams and prototyping, but in my experience these creative exercises were rarely done because of how expensive the production overhead was to make a demo of anything. Tools like Mazat can help people execute on creative vision more quickly.</p>
    <p>I hope that one day anyone can make whatever website, app, game, movie, or video they dream of, with their own imagination as the only limit.</p>`,
  ],
  license: [
    "License & credits",
    `<p>Mazat is free and open source under the <a href="https://github.com/maravillalabs/mazat/blob/main/LICENSE">MIT License</a>.</p>
    <p><strong>You can use characters created with Mazat in personal and commercial projects</strong>, including games, films, animations, videos and other creative works. Maravilla Labs requires no royalties, attribution or additional purchases to use your exported characters.</p>
    <p>You are welcome to fork Mazat, modify the editor, extend its asset library and build your own character creation tools.</p>
    <p>Third-party assets featured in the Canopy Walk demo are subject to their respective licenses. Assets you import yourself remain subject to their original terms.</p>
    <p>See <a id="notices">credits and notices</a>.</p>
    <p>Copyright © 2026 Maravilla Labs LLC.</p>
    <h2>Credits</h2>
    <p>The Character idles and Crowd idles in the Motion tab come from the Free Animation Pack by Animaster Studio and 59 Crowd Idle Motion capture animations by Vernac Studios, shared under CC BY 4.0. They were retargeted to the VRM skeleton, resampled and looped for Mazat. The third-party notices list each clip and its source.</p>
    <p>Canopy Walk uses the procedural park from GameFeelings Test. The original radio, reference materials and animation packs are excluded.</p>
    <pre id="legal"></pre>`,
  ],
};
