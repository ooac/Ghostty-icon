#import <AppKit/AppKit.h>

static NSBundle *FindGhosttyBundle(void) {
    const char *envPath = getenv("GHOSTTY_APP_PATH");
    if (envPath != NULL && strlen(envPath) > 0) {
        NSBundle *bundle = [NSBundle bundleWithPath:[NSString stringWithUTF8String:envPath]];
        if (bundle != nil) {
            return bundle;
        }
    }

    NSURL *workspaceURL = [[NSWorkspace sharedWorkspace] URLForApplicationWithBundleIdentifier:@"com.mitchellh.ghostty"];
    if (workspaceURL != nil) {
        NSBundle *bundle = [NSBundle bundleWithURL:workspaceURL];
        if (bundle != nil) {
            return bundle;
        }
    }

    NSArray<NSString *> *fallbackPaths = @[
        @"/Applications/Ghostty.app",
        [@"~/Applications/Ghostty.app" stringByExpandingTildeInPath]
    ];

    for (NSString *fallbackPath in fallbackPaths) {
        NSBundle *bundle = [NSBundle bundleWithPath:fallbackPath];
        if (bundle != nil) {
            return bundle;
        }
    }

    return nil;
}

static BOOL SaveImage(NSImage *image, NSString *outputPath) {
    const NSInteger side = 512;
    NSBitmapImageRep *rep = [[NSBitmapImageRep alloc]
        initWithBitmapDataPlanes:NULL
        pixelsWide:side
        pixelsHigh:side
        bitsPerSample:8
        samplesPerPixel:4
        hasAlpha:YES
        isPlanar:NO
        colorSpaceName:NSCalibratedRGBColorSpace
        bytesPerRow:0
        bitsPerPixel:0];

    if (rep == nil) {
        return NO;
    }

    NSGraphicsContext *context = [NSGraphicsContext graphicsContextWithBitmapImageRep:rep];
    [NSGraphicsContext saveGraphicsState];
    [NSGraphicsContext setCurrentContext:context];
    [[NSColor clearColor] setFill];
    NSRectFill(NSMakeRect(0, 0, side, side));
    [image drawInRect:NSMakeRect(0, 0, side, side)
             fromRect:NSZeroRect
            operation:NSCompositingOperationSourceOver
             fraction:1.0
       respectFlipped:NO
                hints:@{NSImageHintInterpolation: @(NSImageInterpolationHigh)}];
    [NSGraphicsContext restoreGraphicsState];

    NSData *png = [rep representationUsingType:NSBitmapImageFileTypePNG properties:@{}];
    return [png writeToFile:outputPath atomically:YES];
}

int main(int argc, const char * argv[]) {
    @autoreleasepool {
        if (argc < 2) {
            fprintf(stderr, "用法：export-icons <输出目录>\n");
            return 2;
        }

        NSString *outputDir = [NSString stringWithUTF8String:argv[1]];
        NSBundle *ghosttyBundle = FindGhosttyBundle();
        if (ghosttyBundle == nil) {
            fprintf(stderr, "找不到 Ghostty.app，可设置 GHOSTTY_APP_PATH=/path/to/Ghostty.app 后重试\n");
            return 1;
        }

        NSDictionary<NSString *, NSString *> *assets = @{
            @"official": @"AppIconImage",
            @"blueprint": @"BlueprintImage",
            @"chalkboard": @"ChalkboardImage",
            @"microchip": @"MicrochipImage",
            @"glass": @"GlassImage",
            @"holographic": @"HolographicImage",
            @"paper": @"PaperImage",
            @"retro": @"RetroImage",
            @"xray": @"XrayImage"
        };

        NSFileManager *fileManager = [NSFileManager defaultManager];
        [fileManager createDirectoryAtPath:outputDir
               withIntermediateDirectories:YES
                                attributes:nil
                                     error:nil];

        for (NSString *iconID in assets) {
            NSString *assetName = assets[iconID];
            NSImage *image = [ghosttyBundle imageForResource:assetName];
            if (image == nil) {
                fprintf(stderr, "无法读取资源：%s\n", [assetName UTF8String]);
                return 1;
            }

            NSString *outputPath = [outputDir stringByAppendingPathComponent:[NSString stringWithFormat:@"%@.png", iconID]];
            if (!SaveImage(image, outputPath)) {
                fprintf(stderr, "无法写入：%s\n", [outputPath UTF8String]);
                return 1;
            }
        }
    }

    return 0;
}
