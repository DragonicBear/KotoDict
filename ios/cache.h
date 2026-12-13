// Use a fixed pair of files in the guest app's persistent Library directory.
@interface NSString : NSObject
+ (id)stringWithContentsOfFile:(id)file encoding:(unsigned long)encoding error:(void *)error;
- (id)stringByAppendingString:(id)string;
- (id)stringByAppendingPathComponent:(id)component;
- (_Bool)isEqualToString:(id)other;
- (_Bool)writeToFile:(id)file atomically:(_Bool)atomic encoding:(unsigned long)encoding error:(void *)error;
@end
extern NSString *NSHomeDirectory(void);
@interface WKContentWorld : NSObject
+ (id)pageWorld;
@end
@interface WKUserContentController : NSObject
- (void)addScriptMessageHandlerWithReply:(id)handler contentWorld:(id)world name:(id)name;
@end
@interface WKScriptMessage : NSObject
- (NSString *)name;
- (NSString *)body;
@end
