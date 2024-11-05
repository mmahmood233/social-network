window.loginSuccess = function() {
    fetch('/set-user-online', { method: 'POST' })
        .then(() => {
            showMainPage();
            connectWebSocket();
        })
        .catch(error => console.error('Error setting user online:', error));
};

document.addEventListener('DOMContentLoaded', function () {
    const authContainer = document.querySelector('.auth-container');
    const mainPage = document.querySelector('.main-page');
    const createPostPage = document.querySelector('.create-post-page');
    // const chatArea = document.querySelector('.chat-area');
    const chatButton = document.getElementById('chat-button');
    const backToMainFromChat = document.getElementById('back-to-main-from-chat');
    const chatPage = document.querySelector('.chat-page');
    const registerForm = document.getElementById('register-form');
    const loginFormElement = document.getElementById('login-form-element');
    const createPostButton = document.getElementById('create-post-button');
    const backToMainButton = document.getElementById('back-to-main');
    const logoutButton = document.getElementById('logout-button');
    const logoutButton1 = document.getElementById('logout-button1');
    const logoutButton2 = document.getElementById('logout-button2');
    const goToLoginButton = document.getElementById('go-to-login');
    const goToRegisterButton = document.getElementById('go-to-register');
    const globalChatContainer = document.getElementById('global-chat-container');
    const toggleChatButton = document.getElementById('toggle-chat-button');
    const chatArea = globalChatContainer.querySelector('.chat-area');
    toggleChatButton.addEventListener('click', function() {
        chatArea.style.display = chatArea.style.display === 'none' ? 'block' : 'none';
        if (chatArea.style.display === 'block') {
            loadChatArea();
        }
    });

    let socket;
    let currentChatUser = null;
    let currentUser = null;

    chatButton.addEventListener('click', toggleChatArea);
    function hideAllSections() {
        authContainer.style.display = 'none';
        mainPage.style.display = 'none';
        createPostPage.style.display = 'none';
        chatPage.style.display = 'none';
    }

    function updateGlobalChatContainerClickHandlers() {
    const chatAreaList = document.querySelector('.global-chat-container .chat-area ul');
    if (!chatAreaList) return;
    chatAreaList.querySelectorAll('li').forEach(userItem => {
        userItem.onclick = function() {
            const userId = parseInt(this.dataset.userId);
            if (userId === currentUser) {
                alert("You can't chat with yourself!");
                return;
            }
            navigateToChatPage(userId);
        };
    });
}

function navigateToChatPage(userId) {
    // Hide all other pages
    document.querySelectorAll('.main-page, .create-post-page, .auth-container').forEach(el => {
        el.style.display = 'none';
    });
    // Show the chat page
    const chatPage = document.querySelector('.chat-page');
    chatPage.style.display = 'block';
    // Load the chat area and open the specific chat window
    loadChatArea().then(() => {
        showChatWindow(userId);
    });
}

function toggleGlobalChatContainerVisibility() {
    const authContainer = document.querySelector('.auth-container');
    const globalChatContainer = document.getElementById('global-chat-container');
    
    if (authContainer && globalChatContainer) {
        if (authContainer.style.display !== 'none') {
            globalChatContainer.style.display = 'none';
        } else {
            globalChatContainer.style.display = 'block';
        }
    }
}

    function showRegisterForm() {
        hideAllSections();
        authContainer.style.display = 'block';
        registerForm.style.display = 'block';
        loginFormElement.style.display = 'none';
        toggleGlobalChatContainerVisibility();
    }

    function showLoginForm() {
        hideAllSections();
        authContainer.style.display = 'block';
        loginFormElement.style.display = 'block';
        registerForm.style.display = 'none';
        toggleGlobalChatContainerVisibility();
    }

    function showMainPage() {
        console.log('Showing main page');
        hideAllSections();
        const mainPage = document.querySelector('.main-page');
        if (mainPage) {
            mainPage.style.display = 'block';
            console.log('Main page displayed');
            
            loadPosts();
            loadChatArea();
            connectWebSocket();
    
            // Add this: Fetch the current user's ID
            fetch('/get-current-user')
                .then(response => response.json())
                .then(data => {
                    currentUser = data.userId;
                })
                .catch(error => console.error('Error fetching current user:', error));
            
            toggleGlobalChatContainerVisibility();
        } else {
            console.error('Main page element not found');
        }
    }


    function toggleChatArea() {
        if (chatArea.style.display === 'none') {
            loadChatArea();
            chatArea.style.display = 'block';
        } else {
            chatArea.style.display = 'none';
        }
    }

    function showCreatePostPage() {
        hideAllSections();
        createPostPage.style.display = 'block';
    }


    function showChatPage() {
        console.log('Showing chat page');
        hideAllSections();
        chatPage.style.display = 'block';
        const chatArea = document.querySelector('.chat-area');
        chatArea.style.display = 'block'; // Ensure chat area is visible
        setTimeout(() => {
            loadChatArea();
            connectWebSocket();
        }, 100);
    }


    function loadPosts() {
        console.log('Loading posts...');
        fetch('/get-posts')
            .then(response => response.text())
            .then(html => {
                console.log('Received posts HTML:', html);
                const postFeed = document.getElementById('post-feed');
                if (postFeed) {
                    // Create a temporary div to hold the HTML
                    const tempDiv = document.createElement('div');
                    tempDiv.innerHTML = html;
                    
                    // Escape HTML in comments
                    tempDiv.querySelectorAll('.comment p').forEach(commentP => {
                        commentP.textContent = commentP.textContent; // This re-escapes the HTML
                    });
                    
                    postFeed.innerHTML = tempDiv.innerHTML;
                    console.log('Posts updated');
                    document.querySelectorAll('.post').forEach(post => {
                        const commentsSection = post.querySelector('.comments');
                        const commentForm = post.querySelector('.comment-form');
                        if (commentsSection) {
                            commentsSection.style.display = 'none';
                        }
                        if (commentForm) {
                            commentForm.style.display = 'none';
                            commentForm.dataset.postId = post.dataset.id;
                        }
                        post.addEventListener('click', handlePostClick);
                        const comments = post.querySelectorAll('.comment');
                        comments.forEach(attachCommentEventListeners);
                    });
                    attachCommentListeners();
                    addLikeDislikeListeners();
                } else {
                    console.error('Post feed element (#post-feed) not found in the DOM');
                    console.log('Current DOM structure:', document.body.innerHTML);
                }
            })
            .catch(error => {
                console.error('Error loading posts:', error);
            });
    }


    function attachCommentListeners() {
        document.querySelectorAll('.comment-form').forEach(form => {
            form.removeEventListener('submit', handleCommentSubmit);
            form.addEventListener('submit', handleCommentSubmit);
        });
    }
   
   
    function handlePostClick(e) {
        if (e.target.classList.contains('like-post') ||
            e.target.classList.contains('dislike-post') ||
            e.target.closest('.comment-form')) {
            return; // Don't toggle comments when like/dislike buttons or comment form are clicked
        }
        const commentsSection = this.querySelector('.comments');
        const commentForm = this.querySelector('.comment-form');
        if (commentsSection && commentForm) {
            const isHidden = commentsSection.style.display === 'none';
            commentsSection.style.display = isHidden ? 'block' : 'none';
            commentForm.style.display = isHidden ? 'block' : 'none';
            if (isHidden) {
                loadComments(this.dataset.id, commentsSection);
            }
        }
    }


    function loadComments(postId, commentsSection) {
        fetch(`/get-comments?postID=${postId}`)
            .then(response => response.text())
            .then(html => {
                const tempDiv = document.createElement('div');
                tempDiv.innerHTML = html;
                
                // Replace <pre> elements with their textContent
                tempDiv.querySelectorAll('pre.comment-content').forEach(pre => {
                    const textNode = document.createTextNode(pre.textContent);
                    pre.parentNode.replaceChild(textNode, pre);
                });
                
                commentsSection.innerHTML = tempDiv.innerHTML;
                attachCommentEventListeners(commentsSection);
            })
            .catch(error => console.error('Error loading comments:', error));
    }
    
    chatButton.addEventListener('click', showChatPage);
    backToMainFromChat.addEventListener('click', showMainPage);
   
    function loadChatArea() {
        return fetch('/get-chat-area')
            .then(response => response.json())
            .then(data => {
                const chatAreaList = document.querySelector('.global-chat-container .chat-area ul');
                chatAreaList.innerHTML = '';
    
                // Sort users based on last message timestamp or alphabetically
                const sortedUsers = data.users
                    .filter(user => user.UserID !== currentUser)
                    .sort((a, b) => {
                        if (a.lastMessageTimestamp && b.lastMessageTimestamp) {
                            return new Date(b.lastMessageTimestamp) - new Date(a.lastMessageTimestamp);
                        } else if (a.lastMessageTimestamp) {
                            return -1;
                        } else if (b.lastMessageTimestamp) {
                            return 1;
                        } else {
                            return a.NickName.localeCompare(b.NickName);
                        }
                    });
    
                sortedUsers.forEach(user => {
                    const userItem = document.createElement('li');
                    userItem.dataset.userId = user.UserID;
                    const status = user.Status || 'offline';
                    userItem.innerHTML = `${user.NickName} - <span class="${status}">${status}</span>`;
                    chatAreaList.appendChild(userItem);
                });
    
                updateGlobalChatContainerClickHandlers();
    
                // Update chat log with recent chats
                data.recentChats.forEach(chat => {
                    if (chat.userId !== currentUser) {
                        updateChatLog(chat.userId, chat.userName, true);
                    }
                });
            })
            .catch(error => console.error('Error loading chat area:', error));
    }
    
    
    
    let chatLog = [];

    function renderChatLog() {
        const chatLogList = document.getElementById('chat-log-list');
        chatLogList.innerHTML = '';
        
        chatLog.forEach(user => {
            // Skip rendering the current user in the recent chat box
            if (user.id === currentUser) {
                return;
            }
    
            const li = document.createElement('li');
            li.className = 'chat-log-item';
            
            const nameSpan = document.createElement('span');
            nameSpan.textContent = user.name;
            
            li.appendChild(nameSpan);
            
            if (unreadCounts[user.id] && unreadCounts[user.id] > 0) {
                const badge = document.createElement('span');
                badge.className = 'unread-badge';
                badge.textContent = unreadCounts[user.id];
                li.appendChild(badge);
            }
            
            li.dataset.userId = user.id;
            li.addEventListener('click', () => showChatWindow(user.id));
            
            if (user.id === currentChatUser) {
                li.classList.add('active');
            }
            
            chatLogList.appendChild(li);
        });
    }
    
    // Make sure this function is correctly implemented
    function updateChatLog(userId, userName, receivedMessage = false) {
        let userIndex = chatLog.findIndex(user => user.id === userId);
    
        if (userIndex !== -1) {
            if (receivedMessage) {
                let user = chatLog.splice(userIndex, 1)[0];
                chatLog.unshift(user);
            }
        } else {
            chatLog.unshift({ id: userId, name: userName });
            
            if (chatLog.length > 10) {
                chatLog.pop();
            }
        }
    
        renderChatLog();
    }
    

    function showChatWindow(userId) {
        // Check if switching to a new user
        if (userId !== currentChatUser) {
            messageOffset = 0;
            allMessagesLoaded = false;
        }
        
        // Set the current chat user
        currentChatUser = userId;
        
        // Get DOM elements
        const chatWindow = document.querySelector('.chat-window');
        const chatMessages = document.getElementById('chat-messages');
        const chatForm = document.getElementById('chat-form');
        const currentChatUserDiv = document.getElementById('current-chat-user');
        const typingIndicator = currentChatUserDiv.querySelector('.typing-indicator');
        if (typingIndicator) {
            typingIndicator.remove();
        }

        // Show chat window and clear existing messages
        chatWindow.style.display = 'block';
        chatMessages.innerHTML = '';
        chatForm.style.display = 'flex';
    
        // Get username and update chat log
        const userItem = document.querySelector(`.chat-area li[data-user-id="${userId}"]`);
        const userName = userItem ? userItem.textContent.split(' - ')[0] : 'Unknown User';
        updateChatLog(userId, userName);

        currentChatUserDiv.textContent = userName;
        currentChatUserDiv.style.display = 'block';
    
        // Highlight active user in chat log
        const chatLogList = document.getElementById('chat-log-list');
        chatLogList.querySelectorAll('li').forEach(li => {
            li.classList.remove('active');
            if (parseInt(li.dataset.userId) === userId) {
                li.classList.add('active');
            }
        });
    
        // Reset message loading state
        messageOffset = 0;
        allMessagesLoaded = false;
        
        // Load message history and update chat area
        loadMessageHistory(userId);
        updateChatAreaForUser(userId);
    
        // Reset unread count for this user
        resetUnreadCount(userId);
    
        // Set up scroll event for loading more messages
        chatMessages.removeEventListener('scroll', scrollHandler);
        chatMessages.addEventListener('scroll', scrollHandler);
    
        // Subscribe to real-time updates if WebSocket is open
        if (socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({
                type: 'subscribe',
                chatId: userId
            }));
        }
    }
    

function updateChatAreaForUser(userId) {
    // First, ensure the chat area is loaded
    loadChatArea().then(() => {
        // Find the user in the chat area list and highlight it
        const userItems = document.querySelectorAll('.chat-area li');
        userItems.forEach(item => {
            if (item.dataset.userId === userId.toString()) {
                item.classList.add('active');
            } else {
                item.classList.remove('active');
            }
        });
    });
}

    function addLikeDislikeListeners() {
        document.querySelectorAll('.like-post').forEach(button => {
            button.addEventListener('click', handleLikePost);
        });
        document.querySelectorAll('.dislike-post').forEach(button => {
            button.addEventListener('click', handleDislikePost);
        });
        document.querySelectorAll('.like-comment').forEach(button => {
            button.addEventListener('click', handleLikeComment);
        });
        document.querySelectorAll('.dislike-comment').forEach(button => {
            button.addEventListener('click', handleDislikeComment);
        });
    }

    function handleUnauthorized() {
        alert('Your session has expired. Please log in again.');
        showLoginForm();
    }

    function handleResponse(response) {
        if (!response.ok) {
            if (response.status === 401 || response.status === 500) {
                throw new Error('Unauthorized');
            }
            return response.text().then(text => {
                throw new Error(text);
            });
        }
        return response.json();
    }


    function handleInteractionError(error, action) {
        if (error.message === 'Unauthorized') {
            handleUnauthorized();
        } else {
            console.log(`Error ${action}:`, error.message);
        }
    }

    function handleLikePost(e) {
        e.preventDefault();
        e.stopPropagation(); //to handle an event separately
        const postId = e.target.dataset.postId;
        fetch(`/like-post?postID=${postId}`, { 
            method: 'POST',
            credentials: 'include'
        })
        .then(handleResponse)
        .then(data => {
            updatePostLikeDislikeCounts(postId, data.likeCount, data.dislikeCount);
        })
        .catch(error => handleInteractionError(error, 'liking post'));
    }
    
    function handleDislikePost(e) {
        e.preventDefault();
        e.stopPropagation();
        const postId = e.target.dataset.postId;
        fetch(`/dislike-post?postID=${postId}`, { 
            method: 'POST',
            credentials: 'include'
        })
        .then(handleResponse)
        .then(data => {
            updatePostLikeDislikeCounts(postId, data.likeCount, data.dislikeCount);
        })
        .catch(error => handleInteractionError(error, 'disliking post'));
    }
    
    
    function updatePostLikeDislikeCounts(postId, likeCount, dislikeCount) {
        const postElement = document.querySelector(`.post[data-id="${postId}"]`);
        if (postElement) {
            const likeButton = postElement.querySelector('.like-post');
            const dislikeButton = postElement.querySelector('.dislike-post');
            
            if (likeCount !== null && likeButton) {
                likeButton.textContent = `Like (${likeCount})`;
            }
            if (dislikeCount !== null && dislikeButton) {
                dislikeButton.textContent = `Dislike (${dislikeCount})`;
            }
        }
    }
    
    
    function handleLikeComment(e) {
        e.preventDefault();
        e.stopPropagation();
        const commentId = e.target.dataset.commentId;
        fetch(`/like-comment?commentID=${commentId}`, { 
            method: 'POST',
            credentials: 'include'
        })
        .then(handleResponse)
        .then(data => {
            if (data.success) {
                updateCommentLikeDislikeCounts(commentId, data.likeCount, data.dislikeCount);
            }
        })
        .catch(error => handleInteractionError(error, 'liking comment'));
    }
    
    function handleDislikeComment(e) {
        e.preventDefault();
        e.stopPropagation();
        const commentId = e.target.dataset.commentId;
        fetch(`/dislike-comment?commentID=${commentId}`, { 
            method: 'POST',
            credentials: 'include'
        })
        .then(handleResponse)
        .then(data => {
            if (data.success) {
                updateCommentLikeDislikeCounts(commentId, data.likeCount, data.dislikeCount);
            }
        })
        .catch(error => handleInteractionError(error, 'disliking comment'));
    }
    

function updateCommentLikeDislikeCounts(commentId, likeCount, dislikeCount) {
    const commentElement = document.querySelector(`.comment[data-id="${commentId}"]`);
    if (commentElement) {
        const likeButton = commentElement.querySelector('.like-comment');
        const dislikeButton = commentElement.querySelector('.dislike-comment');
        
        if (likeButton) {
            likeButton.textContent = `Like (${likeCount})`;
        }
        if (dislikeButton) {
            dislikeButton.textContent = `Dislike (${dislikeCount})`;
        }
    }
}


document.getElementById('post-form').addEventListener('submit', function (e) {
    e.preventDefault();
    const content = escapeHtml(this.content.value);
    const categories = Array.from(this.querySelectorAll('input[name="category"]:checked')).map(checkbox => checkbox.value);
    const formData = new FormData();
    formData.append('postCont', content);
    categories.forEach(category => formData.append('catCont', category));
    fetch('/create-post', {
        method: 'POST',
        body: formData,
        credentials: 'include'  // Include credentials to ensure session cookie is sent
    })
    .then(response => {
        if (!response.ok) {
            if (response.status === 401) {
                throw new Error('Unauthorized');
            }
            return response.text().then(text => { throw new Error(text) });
        }
        return response.text();
    })
    .then(message => {
        console.log(message);
        this.reset();
        showMainPage();
    })
    .catch(error => {
        console.error('Error:', error);
        if (error.message === 'Unauthorized') {
            alert('Your session has expired. Please log in again.');
            showLoginForm();
        } else {
            alert('Failed to create post: ' + error.message);
        }
    });
});


function handleLogout() {
    fetch('/logout', {
        method: 'POST',
        credentials: 'include'
    })
    .then(response => {
        if (response.ok) {
            // Clear any user-specific data
            currentUser = null;
            socket.close(); // Close the WebSocket connection
            // Reset UI to login state
            hideAllSections();
            showLoginForm();
            // Clear any cached data or reset necessary states
            chatLog = [];
            unreadCounts = {};
            notificationCount = 0;
            document.getElementById('notificationCount').textContent = '0';
            document.getElementById('notificationContainer').innerHTML = '';
            // Optionally, show a logout success message
            alert('You have been logged out successfully.');
        } else {
            throw new Error('Logout');
        }
    })
    .catch(error => {
        console.error('Error:', error);
        alert('Logout');
    });
}


// Update all logout button event listeners
[logoutButton, logoutButton1, logoutButton2].forEach(button => {
    button.addEventListener('click', handleLogout);
});
   

let processedMessageIds = new Set();

function connectWebSocket() {
    if (socket && socket.readyState === WebSocket.OPEN) {
        console.log('WebSocket already connected');
        return;
    }
    socket = new WebSocket('ws://' + window.location.host + '/ws');
    socket.onopen = function() {
        console.log('WebSocket connected');
    };
    socket.onmessage = function(event) {
        const msg = JSON.parse(event.data);
        if (msg.type === 'chat') {
            handleChatMessage(msg);
            loadChatArea(); // Reload the chat area to reflect the changes
        } else if (msg.type === 'new_post') {
            handleNewPost(msg.content.post);
        } else if (msg.type === 'new_comment') {
            handleNewComment(msg.content.comment);
        } else if (msg.type === 'post_like_update') {
            updatePostLikeDislikeCounts(msg.content.postID, msg.content.likeCount, msg.content.dislikeCount);
        } else if (msg.type === 'comment_like_update') {
            updateCommentLikeDislikeCounts(msg.content.commentID, msg.content.likeCount, msg.content.dislikeCount);
        } else if (msg.type === 'user_status') {
            updateUserStatus(msg.senderId, msg.senderName, msg.content);
            loadChatArea(); // Reload the chat area to reflect the changes
        } else if (msg.type === 'full_user_list') {
            loadChatArea(); // Reload the chat area to reflect the changes
            msg.content.forEach(user => {
                updateUserStatus(user.id, user.name, user.status);
            });
        } else if (msg.type === 'typing') {
            handleTypingIndicator(msg);
        } else if (msg.type === 'notification') {
            showNotification(msg);
        }
        
        if (msg.receiverId === currentUser) {
            fetchNotifications();
        }
    };
    socket.onclose = function(event) {
        console.log('WebSocket disconnected. Reconnecting...');
        setTimeout(connectWebSocket, 1000);
    };
}


function handleChatMessage(msg) {
    console.log('Received message:', msg);
    // Check if this message has already been processed
    if (processedMessageIds.has(msg.id)) {
        console.log('Duplicate message received, ignoring');
        return;
    }
    // Add the message ID to the set of processed messages
    processedMessageIds.add(msg.id);
    // Limit the size of processedMessageIds to prevent memory issues
    if (processedMessageIds.size > 1000) {
        const idsToRemove = Array.from(processedMessageIds).slice(0, 100);
        idsToRemove.forEach(id => processedMessageIds.delete(id));
    }
    if (msg.senderId === currentChatUser || msg.receiverId === currentChatUser) {
        appendMessage(msg.senderId, escapeHtml(msg.content), new Date(msg.createdAt), msg.senderName);
        updateChatLog(msg.senderId, msg.senderName, true);
    } else {
        updateUnreadCount(msg.senderId);
        updateChatLog(msg.senderId, msg.senderName, true);
    }
    if (msg.senderId !== currentUser) {
        showNotification(msg);
        updateChatArea();
        loadChatArea(); // Reload the chat area after receiving a new message
    }
}
    
    function handleNewPost(post) {
        const postFeed = document.querySelector('.post-feed');
        if (postFeed) {
            const existingPost = postFeed.querySelector(`.post[data-id="${post.PostID}"]`);
            if (!existingPost) {
                const postElement = createPostElement(post);
                postFeed.insertBefore(postElement, postFeed.firstChild);
                attachEventListeners(postElement);
            }
        }
    }
    
    function createPostElement(post) {
        const postElement = document.createElement('div');
        postElement.className = 'post';
        postElement.dataset.id = post.PostID;
        // Format the date consistently
    const formattedDate = formatDate(new Date(post.CreatedAt));
    postElement.innerHTML = `
            <h3>Created By: ${escapeHtml(post.UserNickname)}</h3>
            <p>Post Content: ${escapeHtml(post.PostContent)}</p>
            <small>Categories: ${post.Categories.map(escapeHtml).join(", ")}</small>
            <br>
            <small>Created at: ${formattedDate}</small>
            <button class="like-post" data-post-id="${post.PostID}">Like (${post.LikeCount})</button>
            <button class="dislike-post" data-post-id="${post.PostID}">Dislike (${post.DislikeCount})</button>
            <div class="comments" style="display: none;"></div>
            <form class="comment-form" style="display: none;">
                <input type="text" name="comment" placeholder="Add a comment" required>
                <button type="submit">Comment</button>
            </form>
        `;
        return postElement;
    }


    function formatDate1(date) {
        return date.toLocaleDateString('en-GB', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        });
    }
    
    function formatDate(date) {
        return date.toLocaleString('en-GB', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false
        }).replace(/\//g, '-');
    }

    function formatTime(date) {
        return date.toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit'
        });
    }
       
    function attachEventListeners(postElement) {
        postElement.addEventListener('click', handlePostClick);
        const likeButton = postElement.querySelector('.like-post');
        const dislikeButton = postElement.querySelector('.dislike-post');
        const commentForm = postElement.querySelector('.comment-form');
    
        if (likeButton) likeButton.addEventListener('click', handleLikePost);
        if (dislikeButton) dislikeButton.addEventListener('click', handleDislikePost);
        if (commentForm) commentForm.addEventListener('submit', handleCommentSubmit);
    }
        
    function handleNewComment(comment) {
        const post = document.querySelector(`.post[data-id="${comment.PostID}"]`);
        if (post) {
            const commentsSection = post.querySelector('.comments');
            const existingComment = commentsSection.querySelector(`.comment[data-id="${comment.CommentID}"]`);
            if (!existingComment) {
                const commentElement = createCommentElement(comment);
                commentsSection.appendChild(commentElement);
                attachCommentEventListeners(commentElement);
            }
        }
    }   
    
    function attachCommentEventListeners(commentElement) {
        const likeButton = commentElement.querySelector('.like-comment');
        const dislikeButton = commentElement.querySelector('.dislike-comment');
    
        if (likeButton) {
            likeButton.removeEventListener('click', handleLikeComment);
            likeButton.addEventListener('click', handleLikeComment);
        }
        if (dislikeButton) {
            dislikeButton.removeEventListener('click', handleDislikeComment);
            dislikeButton.addEventListener('click', handleDislikeComment);
        }
    }
       
    function handleCommentSubmit(e) {
        e.preventDefault();
        const postId = this.closest('.post').dataset.id;
        const commentContent = this.comment.value;
        addCommentToPost(postId, commentContent);
        this.reset(); // Clear the form after submission
    }
    
    function addCommentToPost(postId, content) {
        const formData = new FormData();
        formData.append('commentCont', content); // Remove escapeHtml here
    
        fetch(`/add-comment?postID=${postId}`, {
            method: 'POST',
            body: formData,
            credentials: 'include'
        })
        .then(handleResponse)
        .then(data => {
            if (data && data.CommentID) {
                appendComment(postId, data);
            }
        })
        .catch(error => handleInteractionError(error, 'adding comment'));
    }
    
    
    function appendComment(postId, comment) {
        const commentsSection = document.querySelector(`.post[data-id="${postId}"] .comments`);
        if (commentsSection) {
            if (!commentsSection.querySelector(`.comment[data-id="${comment.CommentID}"]`)) {
                const commentElement = createCommentElement(comment);
                commentsSection.appendChild(commentElement);
            } else {
                console.log('Comment already exists, not appending again');
            }
        } else {
            console.error('Comments section not found for post:', postId);
        }
    }
      
    function createCommentElement(comment) {
        const commentElement = document.createElement('div');
        commentElement.className = 'comment';
        commentElement.dataset.id = comment.CommentID;
       
        const usernameHeader = document.createElement('h4');
        usernameHeader.textContent = `Commented By ${comment.Username}`;
        commentElement.appendChild(usernameHeader);
    
        const contentDiv = document.createElement('div');
        contentDiv.className = 'comment-content';
        contentDiv.textContent = `Comment Content: ${comment.CommentContent}`;
        commentElement.appendChild(contentDiv);
    
        const dateSmall = document.createElement('small');
        dateSmall.textContent = `Created at: ${formatDate(new Date(comment.CreatedAt))}`;
        commentElement.appendChild(dateSmall);
    
        const likeButton = document.createElement('button');
        likeButton.className = 'like-comment';
        likeButton.dataset.commentId = comment.CommentID;
        likeButton.textContent = `Like (${comment.LikeCount || 0})`;
        commentElement.appendChild(likeButton);
    
        const dislikeButton = document.createElement('button');
        dislikeButton.className = 'dislike-comment';
        dislikeButton.dataset.commentId = comment.CommentID;
        dislikeButton.textContent = `Dislike (${comment.DislikeCount || 0})`;
        commentElement.appendChild(dislikeButton);
    
        attachCommentButtonListeners(commentElement);
    
        return commentElement;
    }
    
    function attachCommentButtonListeners(commentElement) {
        const likeButton = commentElement.querySelector('.like-comment');
        const dislikeButton = commentElement.querySelector('.dislike-comment');
    
        if (likeButton) {
            likeButton.addEventListener('click', handleLikeComment);
        }
        if (dislikeButton) {
            dislikeButton.addEventListener('click', handleDislikeComment);
        }
    }
    
    function updateUserStatus(userId, userName, status) {
        const chatAreaList = chatArea.querySelector('ul');
        if (!chatAreaList) return;
        let userItem = chatAreaList.querySelector(`li[data-user-id="${userId}"]`);
        
        if (!userItem) {
            userItem = document.createElement('li');
            userItem.dataset.userId = userId;
            chatAreaList.appendChild(userItem);
        }
        status = status || 'offline';
        userItem.innerHTML = `${userName} - <span class="${status}">${status}</span>`;
        userItem.onclick = function() {
            if (parseInt(this.dataset.userId) === currentUser) {
                alert("You can't chat with yourself!");
                return;
            }
            showChatWindow(parseInt(this.dataset.userId));
        };
        const userItems = Array.from(chatAreaList.children);
        chatAreaList.innerHTML = '';
        userItems.forEach(item => chatAreaList.appendChild(item));
    }
   
       
    let unreadCounts = {};

    function updateUnreadCount(senderId) {
        if (!unreadCounts[senderId]) {
            unreadCounts[senderId] = 0;
        }
        unreadCounts[senderId]++;
        updateChatLogUI();
    }
    
    function resetUnreadCount(userId) {
        unreadCounts[userId] = 0;
        updateChatLogUI();
    }
    
    function updateChatLogUI() {
        const chatLogList = document.getElementById('chat-log-list');
        chatLogList.querySelectorAll('li').forEach(li => {
            const userId = parseInt(li.dataset.userId);
            const unreadBadge = li.querySelector('.unread-badge');
            if (unreadCounts[userId] && unreadCounts[userId] > 0) {
                if (!unreadBadge) {
                    const badge = document.createElement('span');
                    badge.className = 'unread-badge';
                    badge.textContent = unreadCounts[userId];
                    li.appendChild(badge);
                } else {
                    unreadBadge.textContent = unreadCounts[userId];
                }
            } else if (unreadBadge) {
                unreadBadge.remove();
            }
        });
    }
    
   
    function updateChatArea() {
        loadChatArea().then(() => {
            if (currentChatUser) {
                updateChatAreaForUser(currentChatUser);
            }
        });
    }
   
function showAlertNotification(senderId, senderName, message) {
    const alertNotification = document.createElement('div');
    alertNotification.className = 'alert-notification';
    alertNotification.innerHTML = `
        <div class="alert-content">
            <strong>${senderName}</strong>: ${message}
        </div>
    `;
    document.body.appendChild(alertNotification);
    alertNotification.addEventListener('click', () => {
        document.querySelector('.main-page').style.display = 'none';
        document.querySelector('.chat-page').style.display = 'block';
        showChatWindow(senderId);
        alertNotification.remove();
    });
    setTimeout(() => {
        alertNotification.classList.add('show');
    }, 10);
    setTimeout(() => {
        alertNotification.classList.remove('show');
        setTimeout(() => {
            alertNotification.remove();
        }, 300);
    }, 5000);
}
    
    function showNotification(msg) {
        const isHomePage = document.querySelector('.main-page').style.display !== 'none';
        const isPostPage = document.querySelector('.create-post-page').style.display !== 'none';
    
        if (isHomePage || isPostPage) {
            showAlertNotification(msg.senderId, msg.senderName, msg.content);
        } 
    }
    
let messageOffset = 0;
let isLoading = false;
let allMessagesLoaded = false;
let scrollTimer = null;

function showLoadingIndicator() {
    const chatMessages = document.getElementById('chat-messages');
    const loader = document.createElement('div');
    loader.className = 'message-loader';
    loader.innerHTML = '<div class="loader"></div>';
    chatMessages.insertBefore(loader, chatMessages.firstChild);
}

function removeLoadingIndicator() {
    const loader = document.querySelector('.message-loader');
    if (loader) {
        loader.remove();
    }
}

async function loadMessageHistory(userId, loadMore = false) {
    if (isLoading || allMessagesLoaded) return;
    
    const chatMessages = document.getElementById('chat-messages');
    if (chatMessages.scrollTop !== 0 && loadMore) return;
    isLoading = true;
    showLoadingIndicator();
    try {
        const limit = 10;
        const response = await fetch(`/get-messages?userId=${userId}&offset=${messageOffset}&limit=${limit}`);
        const messages = await response.json();
        
        if (messages.length === 0) {
            allMessagesLoaded = true;
            return;
        }
        const fragment = document.createDocumentFragment();
        messages.forEach(msg => createMessageElement(
            msg.senderId,
            msg.content,
            new Date(msg.createdAt),
            msg.senderName,
            fragment
        ));
        const scrollHeightBefore = chatMessages.scrollHeight;
        const scrollTopBefore = chatMessages.scrollTop;
        removeLoadingIndicator();
        chatMessages.insertBefore(fragment, chatMessages.firstChild);
        if (loadMore) {
            chatMessages.scrollTop = chatMessages.scrollHeight - scrollHeightBefore + scrollTopBefore;
        } else {
            chatMessages.scrollTop = chatMessages.scrollHeight;
        }
        messageOffset += messages.length;
    } catch (error) {
        console.error('Error loading message history:', error);
    } finally {
        isLoading = false;
        removeLoadingIndicator();
    }
}


function createMessageElement(senderId, content, createdAt, senderName, container = null) {
    const messageElement = document.createElement('div');
    const messageType = senderId === currentUser ? 'sent' : 'received';
    messageElement.className = `message ${messageType}`;
    const formattedDate = formatDate1(createdAt);
    const formattedTime = formatTime(createdAt);
    messageElement.innerHTML = `
        <div class="message-header">
            <span class="sender-name">${senderName}</span>
            <span class="message-time">${formattedTime}</span>,
            <span class="message-date">${formattedDate}</span>
        </div>
        <div class="message-bubble">
            <pre class="content">${content}</pre>
        </div>
    `;
    if (container) {
        container.appendChild(messageElement);
    } else {
        const chatMessages = document.getElementById('chat-messages');
        chatMessages.appendChild(messageElement);
    }
}


function scrollHandler() {
    const chatMessages = document.getElementById('chat-messages');
    
    if (chatMessages.scrollTop === 0 && !isLoading && !allMessagesLoaded) {
        if (scrollTimer !== null) {
            clearTimeout(scrollTimer);
        }
        scrollTimer = setTimeout(() => {
            if (chatMessages.scrollTop === 0) {
                loadMessageHistory(currentChatUser, true);
            }
        }, 250); 
    }
}


function appendMessage(senderId, content, createdAt, senderName) {
    const chatMessages = document.getElementById('chat-messages');
    const wasScrolledToBottom = chatMessages.scrollHeight - chatMessages.clientHeight <= chatMessages.scrollTop + 1;
    
    const messageElement = document.createElement('div');
    messageElement.className = `message ${senderId === currentUser ? 'sent' : 'received'}`;
    const formattedDate = formatDate1(createdAt);
    const formattedTime = formatTime(createdAt);
    messageElement.innerHTML = `
        <div class="message-header">
            <span class="sender-name">${senderName}</span>
            <span class="message-time">${formattedTime}</span>,
            <span class="message-date">${formattedDate}</span>
        </div>
        <div class="message-bubble">
            <pre class="content">${content}</pre>
        </div>
    `;
    chatMessages.appendChild(messageElement);
    
    if (wasScrolledToBottom) {
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }
}


function formatTime(date) {
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    if (date.toDateString() === now.toDateString()) {
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } else if (date.toDateString() === yesterday.toDateString()) {
        return 'Yesterday ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } else {
        return date.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' +
               date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
}
 
    let notificationCount = 0;

    function fetchNotifications() {
        fetch('/get-notifications?userId=' + currentUser)
            .then(response => response.json())
            .then(notifications => {
                notificationCount = notifications.length;
               
                const container = document.getElementById('notificationContainer');
                container.innerHTML = '';
                notifications.forEach(n => {
                    const notificationElement = document.createElement('div');
                    notificationElement.dataset.notificationId = n.id;
                    const createdAt = new Date(n.createdAt);
                    const formattedDate = `${createdAt.getDate().toString().padStart(2, '0')}/${(createdAt.getMonth() + 1).toString().padStart(2, '0')}/${createdAt.getFullYear()} ${createdAt.getHours().toString().padStart(2, '0')}:${createdAt.getMinutes().toString().padStart(2, '0')}`;
                    notificationElement.innerHTML = `<strong>${n.sender}:</strong> ${n.message} <span class="notification-time">${formattedDate}</span>`;
                    notificationElement.addEventListener('click', (event) => {
                        event.stopPropagation(); // Prevent the document click from firing
                        openChatAndMarkRead(n);
                    });
                    container.appendChild(notificationElement);
                });
            });
    }
    
    
    notificationContainer.addEventListener('click', function(event) {
        event.stopPropagation();
    });
    document.addEventListener('click', function() {
        notificationContainer.style.display = 'none';
    });
    
setInterval(fetchNotifications, 100);

function openChatAndMarkRead(notification) {
    fetch('/check-session', { credentials: 'include' })
        .then(response => response.json())
        .then(data => {
            if (data.loggedIn) {
                proceedToOpenChat(notification);
            } else {
                handleSessionExpired();
            }
        })
        .catch(error => {
            console.error('Error checking session:', error);
            handleSessionExpired();
        });
}

function proceedToOpenChat(notification) {
    // Hide all pages
    document.querySelectorAll('.main-page, .create-post-page, .auth-container').forEach(el => {
        el.style.display = 'none';
    });
    
    // Show only the chat page
    const chatPage = document.querySelector('.chat-page');
    chatPage.style.display = 'block';
    
    // Ensure the chat page is at the top level
    chatPage.style.position = 'fixed';
    chatPage.style.top = '0';
    chatPage.style.left = '0';
    chatPage.style.width = '100%';
    chatPage.style.height = '100%';
    chatPage.style.zIndex = '9999';
   
    showChatWindow(notification.senderId);
   
    // Remove the notification from the UI immediately
    const notificationElement = document.querySelector(`#notificationContainer div[data-notification-id="${notification.id}"]`);
    if (notificationElement) {
        notificationElement.remove();
    }
   
    // Update the notification counter
    notificationCount = Math.max(0, notificationCount - 1);
    // Delete notification from the server
    fetch(`/mark-notification-read?id=${notification.id}`, { method: 'POST' })
        .then(response => {
            if (response.ok) {
                fetchNotifications(); // Refresh the notifications list
            }
        })
        .catch(error => console.error('Error deleting notification:', error));
   
    document.getElementById('notificationContainer').style.display = 'none';
}


function checkSession() {
    fetch('/check-session')
        .then(response => response.json())
        .then(data => {
            if (data.loggedIn) {
                currentUser = data.userId;
                showMainPage();
            } else {
                showLoginForm();
            }
            toggleGlobalChatContainerVisibility();
        })
        .catch(error => {
            console.error('Error checking session:', error);
            showLoginForm();
            toggleGlobalChatContainerVisibility();
        });
}


document.getElementById('chat-form').addEventListener('submit', function(e) {
    e.preventDefault();
    const input = document.getElementById('chat-input');
    if (currentChatUser && input.value.trim()) {
        const message = {
            type: 'chat',
            receiverId: currentChatUser,
            content: escapeHtml(input.value.trim())
        };
        socket.send(JSON.stringify(message));
        input.value = '';
        
        updateChatLog(currentChatUser, document.querySelector(`.chat-area li[data-user-id="${currentChatUser}"]`).textContent.split(' - ')[0], true);
    }
});


let typingTimer;
const typingTimeout = 500; 

function handleTypingIndicator(msg) {
    if (msg.senderId === currentChatUser) {
        const currentChatUserDiv = document.getElementById('current-chat-user');
        const typingIndicator = currentChatUserDiv.querySelector('.typing-indicator');
        
        if (msg.isTyping) {
            if (!typingIndicator) {
                const indicator = document.createElement('span');
                indicator.className = 'typing-indicator';
                indicator.innerHTML = ' Typing<span class="dot">.</span><span class="dot">.</span><span class="dot">.</span>';
                currentChatUserDiv.appendChild(indicator);
            }
        } else {
            if (typingIndicator) {
                typingIndicator.remove();
            }
        }
    }
}

document.getElementById('chat-input').addEventListener('input', function() {
    if (currentChatUser) {
        clearTimeout(typingTimer);
        
        const typingMessage = {
            type: 'typing',
            receiverId: currentChatUser,
            isTyping: true
        };
        socket.send(JSON.stringify(typingMessage));
        
        typingTimer = setTimeout(() => {
            const stoppedTypingMessage = {
                type: 'typing',
                receiverId: currentChatUser,
                isTyping: false
            };
            socket.send(JSON.stringify(stoppedTypingMessage));
        }, typingTimeout);
    }
});


    createPostButton.addEventListener('click', showCreatePostPage);
    backToMainButton.addEventListener('click', showMainPage);
    goToLoginButton.addEventListener('click', showLoginForm);
    goToRegisterButton.addEventListener('click', showRegisterForm);

    // Initial page load
    checkSession();
    connectWebSocket();
    updateGlobalChatContainerClickHandlers();
    toggleGlobalChatContainerVisibility();
    window.loginSuccess = showMainPage;

document.getElementById('chat-button').addEventListener('click', function() {
    document.querySelector('.main-page').style.display = 'none';
    document.querySelector('.chat-page').style.display = 'block';
    loadChatArea();
});


document.getElementById('back-to-main-from-chat').addEventListener('click', function() {
    document.querySelector('.chat-page').style.display = 'none';
    document.querySelector('.main-page').style.display = 'block';
});


function escapeHtml(unsafe) {
    return unsafe
         .replace(/</g, "&lt;") //<
         .replace(/>/g, "&gt;") //>
}
});