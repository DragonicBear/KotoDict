// Minimal declarations for cross-compilation without an Apple SDK.
typedef struct { double x,y,w,h; } Rect;
@interface NSObject
+ (id)alloc;
- (id)init;
- (void)release;
@end
@interface UIResponder : NSObject @end
@interface UIScreen : NSObject
+ (id)mainScreen;
- (Rect)bounds;
@end
@interface NSBundle : NSObject
+ (id)mainBundle;
- (id)URLForResource:(id)name withExtension:(id)ext;
@end
@interface NSURL : NSObject
- (id)URLByDeletingLastPathComponent;
@end
@interface UIWindow : NSObject
- (id)initWithFrame:(Rect)frame;
- (void)setRootViewController:(id)controller;
- (void)makeKeyAndVisible;
@end
@interface UIViewController : UIResponder
- (void)setView:(id)view;
@end
@interface UIPinchGestureRecognizer : NSObject
- (void)setEnabled:(_Bool)enabled;
@end
@interface UIScrollView : UIResponder
- (UIPinchGestureRecognizer *)pinchGestureRecognizer;
- (void)setBouncesZoom:(_Bool)enabled;
@end
@interface WKWebView : UIResponder
- (UIScrollView *)scrollView;
- (id)initWithFrame:(Rect)frame configuration:(id)configuration;
- (id)loadFileURL:(id)url allowingReadAccessToURL:(id)directory;
@end
#include "cache.h"
#include "vision.h"
#include "downloads.h"
@interface WKWebViewConfiguration : NSObject
- (WKUserContentController *)userContentController;
- (void)setIgnoresViewportScaleLimits:(_Bool)ignore;
@end
@interface KotoDelegate : UIResponder
@property(nonatomic,retain) UIWindow *window;
@end
@implementation KotoDelegate
- (void)userContentController:(id)controller didReceiveScriptMessage:(WKScriptMessage *)message
                 replyHandler:(void (^)(id, id))reply {
    NSString *action=[message name];
    if([action isEqualToString:@"github"]){
        download([message body],0,0,reply);return;
    }
    if([action isEqualToString:@"portrait"]||[action isEqualToString:@"cachedPortrait"]||
       [action isEqualToString:@"savePortrait"]||[action isEqualToString:@"portraitIndex"]){
        portraitRequest(action,[message body],reply);return;
    }
    if ([[message name] isEqualToString:@"pasteImage"]) {
        id image=[[UIPasteboard generalPasteboard] image];
        id result=image ? [UIImagePNGRepresentation(image) base64EncodedStringWithOptions:0] : @"";
        reply(result ?: @"",(id)0);
        return;
    }
    if ([[message name] isEqualToString:@"readCell"]) {
        readCell([message body],reply);
        return;
    }
    if ([[message name] isEqualToString:@"feedback"]) {
        UISelectionFeedbackGenerator *feedback=[[UISelectionFeedbackGenerator alloc] init];
        [feedback selectionChanged];
        [feedback release];
        reply(@"ok",(id)0);
        return;
    }
    id file = [[message name] isEqualToString:@"words"] ? @"Library/KotoWords.json" : @"Library/KotoCharacters.json";
    if ([[message name] isEqualToString:@"catalog"]) file=@"Library/KotoCatalog.json";
    if ([[message name] isEqualToString:@"feed"]) file=@"Library/KotoFeed.json";
    id path = [NSHomeDirectory() stringByAppendingPathComponent:file];
    NSString *text = [message body];
    if ([text isEqualToString:@""]) {
        reply([NSString stringWithContentsOfFile:path encoding:4 error:0] ?: @"", (id)0);
    } else if ([text writeToFile:path atomically:1 encoding:4 error:0]) {
        reply(@"saved", (id)0);
    } else {
        reply((id)0, @"Could not save dictionary");
    }
}
- (_Bool)application:(id)application didFinishLaunchingWithOptions:(id)options {
    Rect frame = [[UIScreen mainScreen] bounds];
    UIWindow *window = [[UIWindow alloc] initWithFrame:frame];
    self.window = window;
    UIViewController *controller = [[UIViewController alloc] init];
    id config = [[WKWebViewConfiguration alloc] init];
    [config setIgnoresViewportScaleLimits:0];
    WKUserContentController *scripts = [config userContentController];
    [scripts addScriptMessageHandlerWithReply:self contentWorld:[WKContentWorld pageWorld] name:@"github"];
    [scripts addScriptMessageHandlerWithReply:self contentWorld:[WKContentWorld pageWorld] name:@"portrait"];
    [scripts addScriptMessageHandlerWithReply:self contentWorld:[WKContentWorld pageWorld] name:@"cachedPortrait"];
    [scripts addScriptMessageHandlerWithReply:self contentWorld:[WKContentWorld pageWorld] name:@"savePortrait"];
    [scripts addScriptMessageHandlerWithReply:self contentWorld:[WKContentWorld pageWorld] name:@"portraitIndex"];
    [scripts addScriptMessageHandlerWithReply:self contentWorld:[WKContentWorld pageWorld] name:@"words"];
    [scripts addScriptMessageHandlerWithReply:self contentWorld:[WKContentWorld pageWorld] name:@"characters"];
    [scripts addScriptMessageHandlerWithReply:self contentWorld:[WKContentWorld pageWorld] name:@"readCell"];
    [scripts addScriptMessageHandlerWithReply:self contentWorld:[WKContentWorld pageWorld] name:@"feedback"];
    [scripts addScriptMessageHandlerWithReply:self contentWorld:[WKContentWorld pageWorld] name:@"catalog"];
    [scripts addScriptMessageHandlerWithReply:self contentWorld:[WKContentWorld pageWorld] name:@"feed"];
    [scripts addScriptMessageHandlerWithReply:self contentWorld:[WKContentWorld pageWorld] name:@"pasteImage"];
    WKWebView *web = [[WKWebView alloc] initWithFrame:frame configuration:config];
    [[web scrollView] setBouncesZoom:0];
    [[[web scrollView] pinchGestureRecognizer] setEnabled:0];
    [controller setView:web];
    [window setRootViewController:controller];
    [window makeKeyAndVisible];
    NSURL *url = [[NSBundle mainBundle] URLForResource:@"index" withExtension:@"html"];
    [web loadFileURL:url allowingReadAccessToURL:[url URLByDeletingLastPathComponent]];
    [config release];
    [web release];
    [controller release];
    [window release];
    return 1;
}
@end
extern int UIApplicationMain(int, char **, id, id);
int main(int argc, char **argv) {
    @autoreleasepool { return UIApplicationMain(argc, argv, (id)0, @"KotoDelegate"); }
}
