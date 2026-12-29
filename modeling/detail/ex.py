import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath='suit_v3.glb')
for im in bpy.data.images:
    if im.size[0]: im.filepath_raw=''+im.name+'.png'; im.file_format='PNG'; im.save(); print(im.name,im.size[:])
bpy.ops.wm.save_as_mainfile(filepath='base.blend')
