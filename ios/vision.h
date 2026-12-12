// Minimal Objective-C declarations for Apple's on-device Vision text recognizer.
@interface UIPasteboard : NSObject
+ (id)generalPasteboard;
- (id)image;
@end
extern id UIImagePNGRepresentation(id image);
@interface NSData : NSObject
- (id)base64EncodedStringWithOptions:(unsigned long)options;
- (id)initWithBase64EncodedString:(id)text options:(unsigned long)options;
@end
@interface NSArray : NSObject
+ (id)arrayWithObject:(id)object;
- (id)firstObject;
@end
@interface NSDictionary : NSObject
+ (id)dictionary;
@end
@interface VNRecognizeTextRequest : NSObject
- (void)setRecognitionLanguages:(id)languages;
- (void)setUsesLanguageCorrection:(_Bool)flag;
- (id)results;
@end
@interface VNImageRequestHandler : NSObject
- (id)initWithData:(id)data options:(id)options;
- (_Bool)performRequests:(id)requests error:(void *)error;
@end
@interface VNRecognizedTextObservation : NSObject
- (id)topCandidates:(unsigned long)count;
- (id)string;
@end
@interface UISelectionFeedbackGenerator : NSObject
- (void)selectionChanged;
@end
typedef void (^Response)(id,id);
extern void *dispatch_get_global_queue(long,unsigned long);
extern void dispatch_async(void *,void (^)(void));
extern char _dispatch_main_q;

static void readCell(NSString *text,Response reply) {
    dispatch_async(dispatch_get_global_queue(0,0),^{
        @autoreleasepool {
            NSData *data=[[NSData alloc] initWithBase64EncodedString:text options:0];
            VNRecognizeTextRequest *request=[[VNRecognizeTextRequest alloc] init];
            [request setRecognitionLanguages:[NSArray arrayWithObject:@"ja-JP"]];
            [request setUsesLanguageCorrection:0];
            VNImageRequestHandler *handler=[[VNImageRequestHandler alloc] initWithData:data options:[NSDictionary dictionary]];
            _Bool ok=[handler performRequests:[NSArray arrayWithObject:request] error:0];
            id line=[[request results] firstObject];
            id result=[[[line topCandidates:1] firstObject] string];
            dispatch_async(&_dispatch_main_q,^{
                reply(result ?: @"",ok ? (id)0 : @"Japanese recognition unavailable");
            });
            [handler release]; [data release]; [request release];
        }
    });
}
