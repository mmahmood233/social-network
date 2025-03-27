// Copy and paste these functions into your profile/page.tsx file at the appropriate locations

// 1. Add this to your interfaces at the top of the file:
interface FollowRequest {
  id: number;
  follower_id: number;
  follower_username: string;
  follower_avatar: string;
  follower_nickname?: string;
  created_at: string;
}

// 2. Add this inside your component before the return statement:

// Function to handle accepting follow requests
const handleAcceptFollow = async (request: FollowRequest) => {
  try {
    const response = await fetch(`${BASE_URL}/api/follow/accept`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify({
        followerId: request.follower_id
      }),
    });
    
    // Rest of your function...
  } catch (error) {
    console.error('Error accepting follow request:', error);
  }
};

// Function to handle post like/dislike
const handleLikeDislike = async (postId: number, action: 'like' | 'dislike') => {
  try {
    const response = await fetch(`${BASE_URL}/api/posts/${action}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify({
        postId
      }),
    });

    if (!response.ok) {
      if (response.status === 401) {
        router.replace('/login');
        return;
      }
      throw new Error('Failed to update like/dislike');
    }

    // Update the selected post if it matches the one being liked/disliked
    if (selectedPost && selectedPost.post_id === postId) {
      if (action === 'like') {
        setSelectedPost({
          ...selectedPost,
          user_liked: !selectedPost.user_liked,
          user_disliked: false,
          like_count: selectedPost.user_liked ? selectedPost.like_count - 1 : selectedPost.like_count + 1,
          dislike_count: selectedPost.user_disliked ? selectedPost.dislike_count - 1 : selectedPost.dislike_count
        });
      } else {
        setSelectedPost({
          ...selectedPost,
          user_disliked: !selectedPost.user_disliked,
          user_liked: false,
          dislike_count: selectedPost.user_disliked ? selectedPost.dislike_count - 1 : selectedPost.dislike_count + 1,
          like_count: selectedPost.user_liked ? selectedPost.like_count - 1 : selectedPost.like_count
        });
      }
    }

    // Refresh posts after like/dislike
    const fetchPosts = async () => {
      if (!userProfile?.userID) return;
      
      try {
        const endpoint = activeTab === 'posts' 
          ? `${BASE_URL}/api/posts/user/${userProfile.userID}` 
          : `${BASE_URL}/api/posts/liked/${userProfile.userID}`;

        const response = await fetch(endpoint, {
          credentials: 'include'
        });

        if (!response.ok) {
          if (response.status === 401) {
            router.replace('/login');
            return;
          }
          throw new Error(`Failed to fetch ${activeTab}`);
        }

        const data = await response.json();

        if (data.success) {
          const posts = data.posts || [];
          if (activeTab === 'posts') {
            setPosts(posts);
            setPostsError(posts.length === 0 ? "No posts made yet" : '');
          } else {
            setLikedPosts(posts);
          }
        } else {
          throw new Error(data.error || `Failed to fetch ${activeTab}`);
        }
      } catch (error) {
        console.error(`Error fetching ${activeTab}:`, error);
        setPostsError((error as Error).message);
        if (activeTab === 'posts') {
          setPosts([]);
        } else {
          setLikedPosts([]);
        }
      }
    };

    fetchPosts();
  } catch (error) {
    console.error('Error updating like/dislike:', error);
  }
};

// Function to handle comment submission
const handleCommentSubmit = async (e: React.FormEvent) => {
  e.preventDefault();
  
  if (!selectedPost) {
    showError('No post selected');
    return;
  }
  
  // Check if comment is empty or exceeds character limit
  if (!newComment.trim() || isSubmittingComment || newComment.length > 150) {
    if (newComment.length > 150) {
      showError('Comment cannot exceed 150 characters');
    }
    return;
  }
  
  setIsSubmittingComment(true);
  
  try {
    const response = await fetch(`${BASE_URL}/api/comments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify({
        postId: selectedPost.post_id,
        content: newComment,
      }),
    });
    
    const data = await response.json();
    
    if (data.success) {
      // Clear comment input
      setNewComment('');
      
      // Create a new comment object
      const newCommentObj: Comment = {
        comment_id: data.comment.id,
        username: userProfile?.username || '',
        user_id: parseInt(currentUserId),
        created_at: new Date().toISOString(),
        comment_content: newComment,
        like_count: 0,
        dislike_count: 0,
        user_liked: false,
        user_disliked: false,
      };
      
      // Add new comment to the list
      setPostComments(prevComments => [newCommentObj, ...prevComments]);
      
      showSuccess('Comment posted successfully');
    } else {
      throw new Error(data.error || 'Failed to post comment');
    }
  } catch (error) {
    console.error('Error creating comment:', error);
    // Only show error toast if we're not just missing comments
    if (error instanceof Error && error.message !== 'Failed to post comment') {
      showError('Failed to create comment');
    }
  } finally {
    setIsSubmittingComment(false);
  }
};
