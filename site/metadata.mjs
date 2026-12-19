import manifest from "../package.json" with { type: "json" };
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from "node:fs";
import { desktopURL, siteURL as base } from "./release.js";
import { guides } from "./guides.js";

const root = "site/dist/";
const photo = base + "mazat.jpg";
const alt = "Mazat 3D Character Editor. Marigold carries sunflowers through a golden field.";
const urls = [];
const details = {
  intro: ["Mazat Documentation", "Learn how to prepare a rigged VRM character for games, animation and storyboards with Mazat's visual editor and agent tools."],
  start: ["Getting Started with Mazat", "Run Mazat in a browser or on Windows and macOS. Choose a template, build a character or open your own VRM 1.0 file."],
  edit: ["Edit a VRM Character", "Explore character materials, hair, clothing, shading and camera controls in Mazat, with visual examples and notes on imported models."],
  export: ["Export a VRM 1.0 Character", "Save an editable project, export a rigged VRM with embedded textures and check your avatar in a game engine."],
  optimize: ["Optimize VRM Models for Games", "Review texture size, geometry, materials and rigging when preparing a VRM character for real-time rendering."],
  agents: ["Edit Characters with AI Agents", "Use Mazat with an AI agent, MCP or the command line. Inspect a VRM file and create character variations from one editable project."],
  engines: ["VRM Game Engine Integration", "Generate integration kits and check VRM materials, rigs and lighting in Unity, Unreal Engine, Godot and Three.js."],
  unity: ["Import VRM into Unity URP", "Use Mazat and UniVRM to bring a VRM 1.0 character into Unity 6 URP. Check outlines, toon shading and the generated preview scene."],
  unreal: ["Import VRM into Unreal Engine", "Bring a Mazat character into Unreal Engine 5.9 with VRM4U. Compare the Studio skeletal mesh and MToon Lit materials."],
  godot: ["Import VRM into Godot", "Set up a Mazat integration kit for Godot, open the preview scene and verify your VRM character's rig, colors and materials."],
  web: ["Load VRM Characters in Three.js", "Use the Mazat loader with Three.js and three-vrm to render, light and update a rigged avatar in the browser."],
  blender: ["Import a Mazat VRM into Blender", "Open an exported character with the VRM Add-on for Blender, preview its materials and check the rig."],
  inspiration: ["The Inspiration Behind Mazat", "How artists, open tools and game development communities inspired the creation of Mazat at Maravilla Labs."],
  license: ["License and Credits", "Read the Mazat MIT license, how you can use exported characters in personal and commercial projects, and credits for the Canopy Walk demo."],
};
const escape = s => s.replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;");
const org = {"@type":"Organization",name:"Maravilla Labs LLC",url:"https://maravilla.fun/"};
function write(path, text) {
  mkdirSync(root + path.slice(0,path.lastIndexOf("/")+1), {recursive:true});
  writeFileSync(root + path, text);
}
function page(html, path, title, description, guide = false) {
  const url = base + path;
  urls.push(url);
  const type = guide ? "TechArticle" : "SoftwareApplication";
  const data = {
    "@context":"https://schema.org", "@type":type, name:title, url, description,
    image:photo, inLanguage:"en", publisher:org,
    ...(guide ? {headline:title,author:org} : {
      name:"Mazat", applicationCategory:"DesignApplication",
      operatingSystem:"Web, Windows, macOS", softwareVersion:manifest.version,
      offers:{"@type":"Offer",price:"0",priceCurrency:"USD"},
      downloadUrl:desktopURL,sameAs:"https://github.com/maravillalabs/mazat"
    })
  };
  const meta = {
    "og:type":guide ? "article" : "website", "og:site_name":"Mazat", "og:locale":"en_US",
    "og:url":url, "og:title":title, "og:description":description,
    "og:image":photo, "og:image:type":"image/jpeg", "og:image:width":"1200", "og:image:height":"630", "og:image:alt":alt,
    "twitter:card":"summary_large_image", "twitter:title":title, "twitter:description":description,
    "twitter:image":photo, "twitter:image:alt":alt,
    description, robots:"index,follow,max-image-preview:large"
  };
  const head = [
    '<title>'+escape(title)+'</title>',
    '<link rel="canonical" href="'+url+'">',
    '<link rel="apple-touch-icon" href="'+base+'icon-180.png">',
    '<link rel="icon" type="image/png" sizes="32x32" href="'+base+'icon-32.png">',
    ...Object.entries(meta).map(([k,v]) => '<meta '+(k.startsWith("og:") ? "property" : "name")+'="'+k+'" content="'+escape(v)+'">'),
    '<script type="application/ld+json">'+JSON.stringify(data).replaceAll("<","\\u003c")+'</script>',
  ].join("\n    ");
  html = html.replace(/<title>[^<]*<\/title>/,"").replace(/<meta\s+name="description"[^>]*>/,"")
    .replace("</head>", () => head+"\n  </head>");
  write(path+"index.html", html);
}
const landing = readFileSync(root+"index.html","utf8")
  .replace('id="repo" hidden', 'id="repo" href="https://github.com/maravillalabs/mazat"')
  .replaceAll('href="#docs"', 'href="./docs/intro/"')
  .replace(/href="#docs\/(\w+)"/g,'href="./docs/$1/"');
page(landing, "", "Mazat — Free 3D Anime Character Editor for Games",
  "Free forever and open source. Prototype faster with a rigged character. Edit it yourself or with your AI agent to save time and tokens.");
page(readFileSync(root+"studio/index.html","utf8"), "studio/", "Mazat Studio — Browser VRM Editor",
  "Create Chibi, Anime and PS2 characters with 12 editable templates, hairstyles, clothing and motion previews. Save a project or export a rigged VRM.");
const nav = Object.entries(guides).map(([id,[title]]) =>
  '<a href="./docs/'+id+'/">'+escape(title)+'</a>').join("");
for (const [id,[heading,body]] of Object.entries(guides)) {
  const [title,desc] = details[id];
  const content = body.replace('<pre id="legal"></pre>',
    () => '<pre id="legal">'+escape(readFileSync("LICENSE","utf8"))+'</pre>').replace(/href="#docs\/(\w+)"/g,'href="./docs/$1/"');
  const html = landing.replace("<head>",'<head>\n    <base href="../../">')
    .replace("<body>",'<body class="docs" data-guide="'+id+'">')
    .replace('<div id="landing">','<div id="landing" hidden>')
    .replace('<section id="guides" hidden','<section id="guides"')
    .replace('<aside></aside>', () => "<aside>"+nav+"</aside>")
    .replace('<article id="doc"></article>', () => '<article id="doc"><h1>'+escape(heading)+'</h1>'+content+'</article>')
    .replace('href="#main"', 'href="./docs/'+id+'/#main"');
  page(html,"docs/"+id+"/",title+" · Mazat Docs",desc,true);
}
for (const file of ["mazat.jpg","icon-32.png","icon-180.png","icon-512.png"])
  copyFileSync("site/social/"+file,root+file);
write("sitemap.xml",'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
  urls.map(u=>'  <url><loc>'+u+'</loc></url>').join("\n")+'\n</urlset>\n');
write("robots.txt","User-agent: *\nAllow: /\nSitemap: "+base+"sitemap.xml\n");
console.log("Prepared",urls.length,"canonical pages and social previews.");
