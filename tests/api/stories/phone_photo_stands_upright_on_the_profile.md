# Phone photo stands upright on the profile

Ann takes a portrait photo with her phone and saves it as her profile
photo. Her phone, held upright, upside down or turned, stores the picture
as its camera took it, plus an EXIF Orientation tag that says how to turn
it. The phone, the browser and the profile's preview all show it turned
right.

## Expected

The saved photo stands as Ann saw it in the preview. A photo with no tag is
saved as it is.

## Why

The avatar is cropped to 256 px and written as WebP from the camera's
pixels, and WebP keeps no Orientation tag: a photo tagged 6 or 8 was saved
lying on its side, one tagged 3 upside down. The picture is now turned by
its tag before the crop.
