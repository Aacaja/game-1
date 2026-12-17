#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>

@interface Game : NSObject <NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate>
@property(strong) NSWindow *window;
@property(strong) WKWebView *view;
@property BOOL quitting;
@end

static NSURL *gameURL(void) {
    return [NSBundle.mainBundle URLForResource:@"Prismatica" withExtension:@"html"];
}

@implementation Game
- (void)applicationDidFinishLaunching:(NSNotification *)notification {
    NSMenu *bar = [NSMenu new];
    NSMenu *menu = [[NSMenu alloc] initWithTitle:@"棱镜纪元"];
    [bar addItemWithTitle:@"棱镜纪元" action:NULL keyEquivalent:@""].submenu = menu;
    [menu addItemWithTitle:@"退出棱镜纪元" action:@selector(terminate:) keyEquivalent:@"q"];
    NSMenu *edit = [[NSMenu alloc] initWithTitle:@"编辑"];
    [bar addItemWithTitle:@"编辑" action:NULL keyEquivalent:@""].submenu = edit;
    [edit addItemWithTitle:@"撤销" action:@selector(undo:) keyEquivalent:@"z"];
    [edit addItemWithTitle:@"剪切" action:@selector(cut:) keyEquivalent:@"x"];
    [edit addItemWithTitle:@"复制" action:@selector(copy:) keyEquivalent:@"c"];
    [edit addItemWithTitle:@"粘贴" action:@selector(paste:) keyEquivalent:@"v"];
    [edit addItemWithTitle:@"全选" action:@selector(selectAll:) keyEquivalent:@"a"];
    NSApp.mainMenu = bar;
    NSSize size = NSScreen.mainScreen.visibleFrame.size;
    CGFloat w = MIN(1440,MIN(size.width*.95,(size.height-45)*16/9));
    self.window = [[NSWindow alloc] initWithContentRect:NSMakeRect(0,0,w,w*9/16)
        styleMask:NSWindowStyleMaskTitled|NSWindowStyleMaskClosable|NSWindowStyleMaskResizable|NSWindowStyleMaskMiniaturizable
        backing:NSBackingStoreBuffered defer:NO];
    self.window.title = @"棱镜纪元 · 余晖之谷";
    self.window.releasedWhenClosed = NO;
    self.window.contentMinSize = NSMakeSize(864,486);
    self.window.delegate = self;
    self.view = [[WKWebView alloc] initWithFrame:self.window.contentView.bounds];
    self.view.navigationDelegate = self;
    self.window.contentView = self.view;
    [self.window center];
    [self.window makeKeyAndOrderFront:nil];
    [self.window makeFirstResponder:self.view];
    [NSApp activateIgnoringOtherApps:YES];
    [self.view loadFileURL:gameURL() allowingReadAccessToURL:gameURL()];
}
- (BOOL)windowShouldClose:(NSWindow *)window { [NSApp terminate:nil]; return NO; }
- (NSApplicationTerminateReply)applicationShouldTerminate:(NSApplication *)app {
    if (!self.quitting) {
        self.quitting = YES;
        [self.view evaluateJavaScript:@"typeof saveJourney === 'function' && saveJourney()"
            completionHandler:^(id result, NSError *error){[app replyToApplicationShouldTerminate:YES];}];
    }
    return NSTerminateLater;
}
- (void)webViewWebContentProcessDidTerminate:(WKWebView *)view { [view reload]; }
@end

int main(int argc, char **argv) {
    @autoreleasepool {
        if (argc==2 && !strcmp(argv[1],"--check")) {
            NSString *html = [NSString stringWithContentsOfURL:gameURL() encoding:NSUTF8StringEncoding error:nil];
            if (![html containsString:@"glCanvas"] || ![html containsString:@"startBtn"] || [html containsString:@"<script src="]) return 1;
            puts("Game resources OK");
            return 0;
        }
        NSApplication *app = NSApplication.sharedApplication;
        [app setActivationPolicy:NSApplicationActivationPolicyRegular];
        __attribute__((objc_precise_lifetime)) Game *delegate = [Game new];
        app.delegate = delegate;
        [app run];
        (void)delegate;
    }
    return 0;
}
