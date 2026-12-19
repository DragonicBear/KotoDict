// Fixed GitHub sources and a URL-keyed portrait store in the guest's Library.
@interface NSString (Downloads)
+ (id)stringWithFormat:(id)format, ...;
- (id)initWithData:(id)data encoding:(unsigned long)encoding;
- (const unsigned char *)UTF8String;
- (_Bool)hasPrefix:(id)prefix;
@end
@interface NSURL (Downloads)
+ (id)URLWithString:(id)url;
- (id)absoluteString;
@end
@interface NSURLRequest : NSObject
+ (id)requestWithURL:(id)url cachePolicy:(unsigned long)policy timeoutInterval:(double)timeout;
@end
@interface NSHTTPURLResponse : NSObject
- (long)statusCode;
- (NSURL *)URL;
@end
@interface NSURLSession : NSObject
+ (id)sharedSession;
- (id)dataTaskWithRequest:(id)request completionHandler:(void (^)(NSData *,NSHTTPURLResponse *,id))handler;
@end
@interface NSURLSessionTask : NSObject
- (void)resume;
@end
@interface NSFileManager : NSObject
+ (id)defaultManager;
- (_Bool)createDirectoryAtPath:(id)path withIntermediateDirectories:(_Bool)flag attributes:(id)attrs error:(void *)err;
- (_Bool)fileExistsAtPath:(id)path;
@end
@interface NSData (Downloads)
+ (id)dataWithContentsOfFile:(id)file;
- (_Bool)writeToFile:(id)file atomically:(_Bool)atomic;
- (unsigned long)length;
@end
@interface UIImage : NSObject
+ (id)imageWithData:(id)data;
@end
@interface NSArray (Downloads)
- (unsigned long)count;
- (id)objectAtIndex:(unsigned long)index;
@end
@interface NSMutableArray : NSArray
+ (id)array;
- (void)addObject:(id)object;
@end

static void respond(Response reply,id value,id problem){
    dispatch_async(&_dispatch_main_q,^{ reply(value,problem); });
}
static _Bool allowedSource(NSString *url,_Bool portrait){
    if(portrait)return [url hasPrefix:@"https://www.kotodaman-db.com/wp-content/uploads/"];
    return [url isEqualToString:@"https://www.kotodaman-db.com/wp-content/themes/cocoon-child-master/lib/character-search/all_characters_search.json"] ||
           [url hasPrefix:@"https://api.github.com/repos/DragonicBear/KotoDict/git/ref/heads/"] ||
           [url hasPrefix:@"https://api.github.com/repos/DragonicBear/KotoDict/git/trees/"] ||
           [url hasPrefix:@"https://raw.githubusercontent.com/DragonicBear/KotoDict/"];
}
static NSString *portraitPath(NSString *dir, NSString *url){
    // Hash the entire URL, including the upload directory and version.
    unsigned long long key=14695981039346656037ULL;
    for(const unsigned char *p=[url UTF8String];p && *p;p++)key=(key^*p)*1099511628211ULL;
    return [dir stringByAppendingPathComponent:[NSString stringWithFormat:@"%016llx.png",key]];
}
static void download(NSString *url,NSString *path,_Bool saveOnly,Response reply){
    NSURL *target=[NSURL URLWithString:url];
    if(!target||!allowedSource(url,path!=0)){respond(reply,0,@"Invalid source");return;}
    id request=[NSURLRequest requestWithURL:target cachePolicy:1 timeoutInterval:path?22:90];
    NSURLSessionTask *task=[[NSURLSession sharedSession] dataTaskWithRequest:request completionHandler:^(NSData *data,NSHTTPURLResponse *response,id error){
        @autoreleasepool {
            if(error||!data){respond(reply,0,@"Network unavailable");return;}
            if([response statusCode]!=200||!allowedSource([[response URL] absoluteString],path!=0)){
                respond(reply,0,[NSString stringWithFormat:@"HTTP %ld",[response statusCode]]);return;
            }
            if(path){
                if([data length]>2097152||![UIImage imageWithData:data]){
                    respond(reply,0,@"Invalid image");return;
                }
                if(![data writeToFile:path atomically:1]){respond(reply,0,@"Storage unavailable");return;}
                respond(reply,saveOnly?@"saved":[data base64EncodedStringWithOptions:0],0);
            }else{
                NSString *body=[[NSString alloc] initWithData:data encoding:4];
                respond(reply,body,body?0:@"Invalid encoding");
                [body release];
            }
        }
    }];
    [task resume];
}
static void portraitRequest(NSString *action,id body,Response reply){
    dispatch_async(dispatch_get_global_queue(0,0),^{
        @autoreleasepool {
            NSString *dir=[NSHomeDirectory() stringByAppendingPathComponent:@"Library/KotoPortraits"];
            NSFileManager *manager=[NSFileManager defaultManager];
            if(![manager createDirectoryAtPath:dir withIntermediateDirectories:1 attributes:0 error:0]){
                respond(reply,0,@"Storage unavailable");return;
            }
            if([action isEqualToString:@"portraitIndex"]){
                NSMutableArray *found=[NSMutableArray array];
                for(unsigned long i=0;i<[body count];i++){
                    NSString *url=[body objectAtIndex:i];
                    if([manager fileExistsAtPath:portraitPath(dir,url)])[found addObject:url];
                }
                respond(reply,found,0);return;
            }
            NSString *path=portraitPath(dir,body);
            _Bool saveOnly=[action isEqualToString:@"savePortrait"];
            if(saveOnly&&[manager fileExistsAtPath:path]){respond(reply,@"saved",0);return;}
            NSData *data=[NSData dataWithContentsOfFile:path];
            if([data length]&&[UIImage imageWithData:data]){
                respond(reply,[data base64EncodedStringWithOptions:0],0);return;
            }
            if([action isEqualToString:@"cachedPortrait"]){respond(reply,@"",0);return;}
            download(body,path,saveOnly,reply);
        }
    });
}
